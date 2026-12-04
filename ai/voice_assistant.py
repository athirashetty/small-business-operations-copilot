"""Voice/Text business command workflow: parse -> match -> validate -> confirm -> execute."""
from __future__ import annotations

import json
import secrets
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.db.orm_models import (
    AIInteraction,
    CreditTransaction,
    CustomerProfile,
    Order,
    Product,
    SalesRecord,
    Shop,
)
from backend.app.routes.customers import compute_customer_balance_paise
from backend.app.services.inventory import adjust_stock, find_product_candidates
from backend.app.services.whatsapp_service import build_whatsapp_link

from .intent_classifier import ParsedCommand, classify_command
from .sales_insights import answer_business_question


def _find_customer_candidates(db: Session, shop_id: int, raw_name: str) -> list[CustomerProfile]:
    key = " ".join((raw_name or "").casefold().strip().split())
    if not key:
        return []
    customers = list(db.scalars(select(CustomerProfile).where(CustomerProfile.shop_id == shop_id)).all())
    exact = [c for c in customers if c.name.casefold() == key]
    if exact:
        return exact
    partial = [c for c in customers if key in c.name.casefold() or c.name.casefold() in key]
    if partial:
        return partial
    # Cross-script transliteration heuristic for common demo names (e.g. ರಮೇಶ್ -> Ramesh)
    kn_map = {"ರಮೇಶ್": "ramesh", "ಸುರೇಶ್": "suresh", "ರಾಹುಲ್": "rahul", "ಪ್ರಿಯಾ": "priya"}
    mapped = kn_map.get(raw_name.strip())
    if mapped:
        return [c for c in customers if mapped in c.name.casefold()]
    return []


def prepare_voice_command(
    *,
    db: Session,
    shop: Shop,
    user_id: int,
    command_text: str,
    language: Optional[str] = None,
) -> dict[str, Any]:
    parsed, resolved_lang = classify_command(command_text, language)

    # Read-only queries execute safely right away without mutating state
    if parsed.intent in ("query_unpaid", "query_sales", "general_question"):
        answer = answer_business_question(
            db=db,
            shop=shop,
            user_id=user_id,
            question=command_text,
            language=resolved_lang,
        )
        return {
            "mode": "query_answer",
            "intent": parsed.intent,
            "language": resolved_lang,
            "requires_confirmation": False,
            "clarification_needed": False,
            "answer": answer["answer"],
            "data": answer.get("data", {}),
            "used_gemini": parsed.used_gemini or answer.get("used_gemini", False),
        }

    # Mutating / communication intents NEVER execute without owner confirmation
    matched_customer = None
    customer_candidates: list[CustomerProfile] = []
    if parsed.customer_name:
        customer_candidates = _find_customer_candidates(db, shop.id, parsed.customer_name)
        if len(customer_candidates) == 1:
            matched_customer = customer_candidates[0]

    matched_product = None
    product_candidates: list[Product] = []
    if parsed.product_name:
        product_candidates = find_product_candidates(db, shop.id, parsed.product_name)
        if len(product_candidates) == 1:
            matched_product = product_candidates[0]

    clarifications: list[str] = []
    if parsed.clarification_question:
        clarifications.append(parsed.clarification_question)
    if parsed.intent in ("add_credit", "record_payment", "remind_payment"):
        if not parsed.customer_name:
            clarifications.append("Customer name is missing.")
        elif len(customer_candidates) == 0:
            clarifications.append(f"No customer matching '{parsed.customer_name}' was found in your shop.")
        elif len(customer_candidates) > 1:
            clarifications.append(
                f"Multiple customers match '{parsed.customer_name}': {', '.join(c.name for c in customer_candidates[:5])}."
            )
    if parsed.intent in ("add_credit", "record_payment", "record_sale") and not parsed.amount_rupees:
        clarifications.append("Amount in rupees is required.")
    if parsed.intent == "add_stock":
        if not parsed.product_name:
            clarifications.append("Product name is missing.")
        elif len(product_candidates) == 0:
            clarifications.append(f"No product matching '{parsed.product_name}' found in inventory.")
        elif len(product_candidates) > 1:
            clarifications.append(
                f"Multiple products match '{parsed.product_name}': {', '.join(p.name for p in product_candidates[:5])}."
            )
        if not parsed.quantity:
            clarifications.append("Quantity to add is required.")

    proposed_action = {
        "intent": parsed.intent,
        "customer_id": matched_customer.id if matched_customer else None,
        "customer_name": matched_customer.name if matched_customer else parsed.customer_name,
        "product_id": matched_product.id if matched_product else None,
        "product_name": matched_product.name if matched_product else parsed.product_name,
        "quantity": parsed.quantity,
        "unit": matched_product.unit if matched_product else parsed.unit,
        "amount_rupees": parsed.amount_rupees,
        "notes": parsed.notes or command_text,
    }

    summary = _describe_proposed_action(proposed_action)
    response = {
        "mode": "action_preview",
        "intent": parsed.intent,
        "language": resolved_lang,
        "requires_confirmation": True,
        "clarification_needed": len(clarifications) > 0,
        "clarification_questions": clarifications,
        "proposed_action": proposed_action,
        "summary": summary,
        "customer_candidates": [{"id": c.id, "name": c.name, "phone": c.phone} for c in customer_candidates],
        "product_candidates": [{"id": p.id, "name": p.name, "unit": p.unit} for p in product_candidates],
        "used_gemini": parsed.used_gemini,
    }

    db.add(
        AIInteraction(
            shop_id=shop.id,
            user_id=user_id,
            role="owner",
            feature="voice_command_preview",
            language=resolved_lang,
            prompt_text=command_text,
            response_json=json.dumps(response, ensure_ascii=False),
            used_gemini=parsed.used_gemini,
        )
    )
    db.commit()
    return response


def _describe_proposed_action(action: dict[str, Any]) -> str:
    intent = action["intent"]
    if intent == "add_credit":
        return f"Record ₹{action.get('amount_rupees') or 0:,.2f} Udhaar credit for {action.get('customer_name') or 'unknown customer'}"
    if intent == "record_payment":
        return f"Record ₹{action.get('amount_rupees') or 0:,.2f} payment from {action.get('customer_name') or 'unknown customer'}"
    if intent == "add_stock":
        return f"Add {action.get('quantity') or 0:g} {action.get('unit') or ''} to {action.get('product_name') or 'unknown product'}"
    if intent == "record_sale":
        return f"Record ₹{action.get('amount_rupees') or 0:,.2f} counter sale"
    if intent == "remind_payment":
        return f"Prepare WhatsApp payment reminder for {action.get('customer_name') or 'customer'}"
    return "Execute shop command"


def confirm_voice_command(
    *,
    db: Session,
    shop: Shop,
    user_id: int,
    payload: dict[str, Any],
) -> dict[str, Any]:
    intent = payload.get("intent")

    if intent in ("add_credit", "record_payment"):
        customer_id = payload.get("customer_id")
        amount_rupees = float(payload.get("amount_rupees") or 0)
        if not customer_id or amount_rupees <= 0:
            raise HTTPException(status_code=400, detail="Valid customer_id and positive amount_rupees are required.")
        cust = db.scalar(
            select(CustomerProfile).where(CustomerProfile.id == customer_id, CustomerProfile.shop_id == shop.id)
        )
        if cust is None:
            raise HTTPException(status_code=404, detail="Customer not found in your shop.")

        tx_type = "credit" if intent == "add_credit" else "payment"
        amount_paise = round(amount_rupees * 100)
        tx = CreditTransaction(
            shop_id=shop.id,
            customer_id=cust.id,
            tx_type=tx_type,
            amount_paise=amount_paise,
            payment_method="udhaar" if tx_type == "credit" else "cash",
            description=str(payload.get("notes") or f"Voice command: {intent}").strip()[:300],
            created_by=user_id,
        )
        db.add(tx)
        db.commit()
        new_bal = compute_customer_balance_paise(db, shop.id, cust.id)
        return {
            "executed": True,
            "intent": intent,
            "message": f"{'Credit' if tx_type == 'credit' else 'Payment'} of ₹{amount_paise / 100:,.2f} saved for {cust.name}. Updated Udhaar balance: ₹{new_bal / 100:,.2f}.",
            "updated_balance": new_bal / 100,
        }

    if intent == "add_stock":
        product_id = payload.get("product_id")
        quantity = float(payload.get("quantity") or 0)
        if not product_id or quantity <= 0:
            raise HTTPException(status_code=400, detail="Valid product_id and positive quantity are required.")
        prod = db.scalar(select(Product).where(Product.id == product_id, Product.shop_id == shop.id))
        if prod is None:
            raise HTTPException(status_code=404, detail="Product not found.")
        adjust_stock(
            db,
            shop_id=shop.id,
            product=prod,
            delta=quantity,
            reason="voice_restock",
            actor_user_id=user_id,
            notes=str(payload.get("notes") or "Confirmed voice restock")[:300],
        )
        db.commit()
        return {
            "executed": True,
            "intent": intent,
            "message": f"Added {quantity:g} {prod.unit} to {prod.name}. New stock: {prod.stock:g} {prod.unit}.",
            "new_stock": prod.stock,
        }

    if intent == "record_sale":
        amount_rupees = float(payload.get("amount_rupees") or 0)
        if amount_rupees <= 0:
            raise HTTPException(status_code=400, detail="Positive sale amount is required.")
        amount_paise = round(amount_rupees * 100)
        order = Order(
            shop_id=shop.id,
            customer_id=payload.get("customer_id"),
            order_number=f"ORD-{secrets.token_hex(3).upper()}",
            status="completed",
            subtotal_paise=amount_paise,
            total_paise=amount_paise,
            warnings_json="[]",
            notes=str(payload.get("notes") or "Voice counter sale")[:500],
            owner_decision="confirmed",
        )
        db.add(order)
        db.flush()
        db.add(
            SalesRecord(
                shop_id=shop.id,
                order_id=order.id,
                customer_id=payload.get("customer_id"),
                quantity=1.0,
                revenue_paise=amount_paise,
                sold_at=datetime.now(timezone.utc),
            )
        )
        db.commit()
        return {
            "executed": True,
            "intent": intent,
            "message": f"Recorded counter sale of ₹{amount_paise / 100:,.2f} ({order.order_number}).",
            "order_number": order.order_number,
        }

    if intent == "remind_payment":
        customer_id = payload.get("customer_id")
        if not customer_id:
            raise HTTPException(status_code=400, detail="Valid customer_id is required.")
        cust = db.scalar(
            select(CustomerProfile).where(CustomerProfile.id == customer_id, CustomerProfile.shop_id == shop.id)
        )
        if cust is None:
            raise HTTPException(status_code=404, detail="Customer not found.")
        if not cust.whatsapp_opt_in:
            raise HTTPException(status_code=403, detail=f"{cust.name} has opted out of WhatsApp reminders.")
        bal = compute_customer_balance_paise(db, shop.id, cust.id)
        amt = float(payload.get("amount_rupees") or (bal / 100))
        msg = f"Namaste {cust.name}, this is a gentle reminder from {shop.name} regarding your pending Udhaar balance of ₹{amt:,.2f}. Thank you!"
        wa = build_whatsapp_link(cust.phone, msg)
        return {
            "executed": True,
            "intent": intent,
            "message": f"WhatsApp reminder draft ready for {cust.name}.",
            "whatsapp": wa,
        }

    raise HTTPException(status_code=400, detail=f"Unsupported command intent '{intent}' for confirmation.")
