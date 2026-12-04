"""Customer Support AI assistant strictly isolated to the authenticated customer's shop and own records."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.db.orm_models import AIInteraction, CustomerProfile, Order, Product, Quotation, Shop
from backend.app.routes.customers import compute_customer_balance_paise

from .gemini_client import generate_text
from .multilingual import normalize_assistant_language

PROMPT_PATH = Path(__file__).resolve().parent / "prompts" / "customer_support.txt"


def answer_customer_query(
    *,
    db: Session,
    shop: Shop,
    customer: CustomerProfile,
    user_id: int,
    question: str,
    language: str = "en",
) -> dict[str, Any]:
    lang = normalize_assistant_language(language)

    products = list(
        db.scalars(select(Product).where(Product.shop_id == shop.id, Product.active.is_(True))).all()
    )
    my_orders = list(
        db.scalars(
            select(Order)
            .where(Order.shop_id == shop.id, Order.customer_id == customer.id)
            .order_by(Order.id.desc())
            .limit(10)
        ).all()
    )
    my_quotes = list(
        db.scalars(
            select(Quotation)
            .where(Quotation.shop_id == shop.id, Quotation.customer_id == customer.id)
            .order_by(Quotation.id.desc())
            .limit(10)
        ).all()
    )
    my_balance_paise = compute_customer_balance_paise(db, shop.id, customer.id)

    scoped_context = {
        "shop": {"name": shop.name, "address": shop.address, "phone": shop.phone},
        "customer_name": customer.name,
        "my_udhaar_balance_inr": my_balance_paise / 100,
        "my_orders": [
            {"order_number": o.order_number, "status": o.status, "total_inr": o.total_paise / 100}
            for o in my_orders
        ],
        "my_quotations": [
            {"quote_number": q.quote_number, "status": q.status, "total_inr": q.total_paise / 100}
            for q in my_quotes
        ],
        "shop_catalog": [
            {"name": p.name, "unit": p.unit, "price_inr": p.selling_price_paise / 100, "in_stock": p.stock > 0}
            for p in products
        ],
    }

    system_prompt = PROMPT_PATH.read_text(encoding="utf-8") if PROMPT_PATH.exists() else ""
    ai_reply = generate_text(
        system_prompt,
        json.dumps({"language": lang, "question": question, "customer_context": scoped_context}, ensure_ascii=False),
    )
    used_gemini = ai_reply is not None

    if not ai_reply:
        q = question.lower()
        if any(k in q for k in ("udhaar", "balance", "owe", "due", "payment")):
            ai_reply = f"Your current verified Udhaar balance with {shop.name} is ₹{my_balance_paise / 100:,.2f}."
        elif any(k in q for k in ("order", "status", "track")):
            if my_orders:
                latest = my_orders[0]
                ai_reply = f"Your latest order {latest.order_number} (₹{latest.total_paise / 100:,.2f}) is currently '{latest.status.replace('_', ' ')}'."
            else:
                ai_reply = f"You have not placed any orders with {shop.name} yet."
        elif any(k in q for k in ("quote", "quotation", "bill", "invoice")):
            if my_quotes:
                latest_q = my_quotes[0]
                ai_reply = f"Your latest quotation {latest_q.quote_number} (₹{latest_q.total_paise / 100:,.2f}) has status '{latest_q.status}'."
            else:
                ai_reply = "You don't have any quotations yet. Send a request from Shop / Products to get an estimate."
        else:
            # Check if customer asked about a specific product price/availability
            matched = [p for p in products if p.name.lower() in q]
            if matched:
                details = "; ".join(
                    f"{p.name}: ₹{p.selling_price_paise / 100:,.2f}/{p.unit} ({'In stock' if p.stock > 0 else 'Out of stock'})"
                    for p in matched[:4]
                )
                ai_reply = f"{details}."
            else:
                ai_reply = (
                    f"Welcome to {shop.name}! I can help with product prices/availability, your orders ({len(my_orders)}), "
                    f"quotations ({len(my_quotes)}), and your Udhaar balance (₹{my_balance_paise / 100:,.2f}). "
                    f"For special requests, please contact the shop owner at {shop.phone or 'the Contact Shop page'}."
                )

    db.add(
        AIInteraction(
            shop_id=shop.id,
            user_id=user_id,
            role="customer",
            feature="customer_support",
            language=lang,
            prompt_text=question,
            response_json=json.dumps({"answer": ai_reply, "used_gemini": used_gemini}, ensure_ascii=False),
            used_gemini=used_gemini,
        )
    )
    db.commit()
    return {
        "answer": ai_reply,
        "language": lang,
        "used_gemini": used_gemini,
    }
