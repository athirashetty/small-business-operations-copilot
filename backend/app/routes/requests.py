"""Product request submission routes (supports structured items and AI natural-language extraction)."""
from __future__ import annotations

import json
import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db.orm_models import CustomerProfile, Order, OrderItem, ProductRequest, Shop
from ..db.session import get_db
from ..models.request import RequestCreate
from ..services.audit import record
from ..services.auth import get_current_user
from ..services.notifications_service import create_notification
from ..services.quotation import build

router = APIRouter(prefix="/api/requests", tags=["requests"])


def _resolve_context(user, db: Session) -> tuple[Shop, CustomerProfile | None]:
    if user.role == "owner":
        shop = db.scalar(select(Shop).where(Shop.owner_id == user.id))
        if shop is None:
            raise HTTPException(status_code=404, detail="Shop not found.")
        return shop, None
    profile = db.scalar(select(CustomerProfile).where(CustomerProfile.user_id == user.id))
    if profile is None:
        raise HTTPException(status_code=404, detail="Customer profile not found.")
    shop = db.get(Shop, profile.shop_id)
    if shop is None:
        raise HTTPException(status_code=404, detail="Shop not found.")
    return shop, profile


def _generate_order_number() -> str:
    return f"ORD-{secrets.token_hex(3).upper()}"


@router.get("")
def list_requests(user=Depends(get_current_user), db: Session = Depends(get_db)):
    shop, customer = _resolve_context(user, db)
    stmt = select(ProductRequest).where(ProductRequest.shop_id == shop.id)
    if customer is not None:
        stmt = stmt.where(ProductRequest.customer_id == customer.id)
    rows = db.scalars(stmt.order_by(ProductRequest.id.desc()).limit(100)).all()
    return {
        "requests": [
            {
                "id": r.id,
                "shop_id": r.shop_id,
                "customer_id": r.customer_id,
                "customer_name": r.customer_name,
                "original_message": r.original_message,
                "language": r.language,
                "input_mode": r.input_mode,
                "status": r.status,
                "extraction": json.loads(r.extraction_json or "{}"),
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_request(
    payload: RequestCreate,
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shop, auth_customer = _resolve_context(user, db)

    customer_id: int | None = None
    customer_name: str | None = payload.customer_name
    if auth_customer is not None:
        customer_id = auth_customer.id
        customer_name = auth_customer.name
    elif payload.customer_id is not None:
        cust = db.scalar(
            select(CustomerProfile).where(
                CustomerProfile.id == payload.customer_id,
                CustomerProfile.shop_id == shop.id,
            )
        )
        if cust is None:
            raise HTTPException(status_code=404, detail="Customer not found in this shop.")
        customer_id = cust.id
        customer_name = cust.name
    elif customer_name and customer_name.strip():
        # Match or create an offline customer profile for walk-in/owner-entered requests
        existing_cust = db.scalar(
            select(CustomerProfile).where(
                CustomerProfile.shop_id == shop.id,
                CustomerProfile.name.ilike(customer_name.strip()),
            )
        )
        if existing_cust:
            customer_id = existing_cust.id
            customer_name = existing_cust.name
        else:
            new_cust = CustomerProfile(shop_id=shop.id, name=customer_name.strip())
            db.add(new_cust)
            db.flush()
            customer_id = new_cust.id
            customer_name = new_cust.name

    extracted_payload = payload.model_dump()
    missing_details = list(payload.missing_details)
    needs_clarification = payload.needs_clarification

    if payload.items is not None:
        items = [i.model_dump() for i in payload.items]
    elif payload.auto_extract:
        from ai.extract_request import extract_order_request

        ai_result = extract_order_request(
            db=db,
            shop_id=shop.id,
            message=payload.original_message,
            language=payload.language,
            user_id=user.id,
            role=user.role,
        )
        items = ai_result["items"]
        missing_details.extend(ai_result.get("missing_details", []))
        needs_clarification = needs_clarification or bool(ai_result.get("needs_clarification"))
        extracted_payload["ai_extraction"] = ai_result
    else:
        items = []

    lines, warnings, subtotal_paise = build(db, shop.id, items)
    if not items:
        warnings.append("No structured items were extracted. Review the message and add items before confirming.")
    if missing_details:
        warnings.extend(f"Clarification needed: {d}" for d in missing_details)
    if any(float(i.get("confidence", 1.0)) < 0.65 for i in items):
        warnings.append("One or more extracted items have low confidence and need review.")

    clarification = (
        needs_clarification
        or bool(missing_details)
        or not items
        or any(line["stock_status"] in ("unmatched", "unit_mismatch", "ambiguous") for line in lines)
    )
    order_status = "request_submitted" if clarification else "awaiting_owner_confirmation"

    req_row = ProductRequest(
        shop_id=shop.id,
        customer_id=customer_id,
        customer_name=customer_name,
        original_message=payload.original_message,
        language=payload.language,
        input_mode=payload.input_mode,
        raw_transcript=payload.raw_transcript,
        extraction_json=json.dumps(extracted_payload, ensure_ascii=False),
        status="needs_clarification" if clarification else "parsed",
    )
    db.add(req_row)
    db.flush()

    order = Order(
        shop_id=shop.id,
        customer_id=customer_id,
        request_id=req_row.id,
        order_number=_generate_order_number(),
        status=order_status,
        subtotal_paise=subtotal_paise,
        tax_paise=0,
        discount_paise=0,
        total_paise=subtotal_paise,
        warnings_json=json.dumps(warnings, ensure_ascii=False),
        notes=payload.notes,
    )
    db.add(order)
    db.flush()

    for line in lines:
        db.add(
            OrderItem(
                order_id=order.id,
                product_id=line["product_id"],
                requested_product=line["requested_product"],
                product_name=line["product_name"],
                quantity=line["quantity"],
                unit=line["unit"],
                unit_price_paise=line["unit_price_paise"],
                cost_price_paise=line["cost_price_paise"],
                line_total_paise=line["line_total_paise"],
                stock_status=line["stock_status"],
                confidence=line["confidence"],
            )
        )

    record(
        db,
        shop_id=shop.id,
        order_id=order.id,
        actor_user_id=user.id,
        event_type="request_received",
        details={"request_id": req_row.id, "input_mode": payload.input_mode},
    )
    record(
        db,
        shop_id=shop.id,
        order_id=order.id,
        actor_user_id=user.id,
        event_type="order_created",
        details={"item_count": len(lines), "total_paise": subtotal_paise, "status": order_status},
    )

    if user.role == "customer":
        create_notification(
            db,
            shop_id=shop.id,
            recipient_role="owner",
            recipient_user_id=shop.owner_id,
            title=f"New request from {customer_name or 'Customer'}",
            message=payload.original_message[:140],
            category="order_request",
            link_path="/owner/requests",
            metadata={"order_id": order.id, "order_number": order.order_number},
        )

    db.commit()
    from .orders import serialize_order
    return serialize_order(db, order.id)
