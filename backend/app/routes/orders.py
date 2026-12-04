"""Order lifecycle routes with strict RBAC, atomic inventory updates, and audit history."""
from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..db.orm_models import CustomerProfile, Order, OrderItem, Product, ProductRequest, SalesRecord, Shop
from ..db.session import get_db
from ..models.order import ClarifyInput, OrderEdit, RejectInput, StatusInput
from ..services.audit import history, record
from ..services.auth import AuthContext, get_current_user, require_owner
from ..services.inventory import adjust_stock
from ..services.notifications_service import create_notification
from ..services.quotation import build

router = APIRouter(prefix="/api/orders", tags=["orders"])

EDITABLE_STATUSES = {"request_submitted", "awaiting_owner_confirmation"}
TERMINAL_STATUSES = {"completed", "cancelled", "rejected"}


def serialize_order(db: Session, order_id: int) -> dict:
    order = db.scalar(
        select(Order)
        .options(selectinload(Order.items))
        .where(Order.id == order_id)
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found.")
    req = db.get(ProductRequest, order.request_id) if order.request_id else None
    cust = db.get(CustomerProfile, order.customer_id) if order.customer_id else None
    try:
        warnings = json.loads(order.warnings_json or "[]")
    except (TypeError, json.JSONDecodeError):
        warnings = []

    return {
        "id": order.id,
        "order_number": order.order_number,
        "shop_id": order.shop_id,
        "customer_id": order.customer_id,
        "customer_name": cust.name if cust else (req.customer_name if req else "Walk-in Customer"),
        "customer_phone": cust.phone if cust else None,
        "request_id": order.request_id,
        "original_message": req.original_message if req else "",
        "language": req.language if req else "en",
        "status": order.status,
        "subtotal_paise": order.subtotal_paise,
        "subtotal": order.subtotal_paise / 100,
        "tax_paise": order.tax_paise,
        "tax": order.tax_paise / 100,
        "discount_paise": order.discount_paise,
        "discount": order.discount_paise / 100,
        "total_paise": order.total_paise,
        "total": order.total_paise / 100,
        "warnings": warnings,
        "notes": order.notes,
        "owner_decision": order.owner_decision,
        "stock_reserved": order.stock_reserved,
        "items": [
            {
                "id": it.id,
                "product_id": it.product_id,
                "requested_product": it.requested_product,
                "product_name": it.product_name,
                "quantity": it.quantity,
                "unit": it.unit,
                "unit_price_paise": it.unit_price_paise,
                "unit_price": (it.unit_price_paise / 100) if it.unit_price_paise is not None else None,
                "line_total_paise": it.line_total_paise,
                "line_total": (it.line_total_paise / 100) if it.line_total_paise is not None else None,
                "stock_status": it.stock_status,
                "confidence": it.confidence,
            }
            for it in order.items
        ],
        "created_at": order.created_at.isoformat() if order.created_at else None,
        "updated_at": order.updated_at.isoformat() if order.updated_at else None,
        "audit": history(db, order.id),
    }


def _get_authorized_order(db: Session, order_id: int, user) -> Order:
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found.")
    if user.role == "owner":
        shop = db.scalar(select(Shop).where(Shop.owner_id == user.id))
        if shop is None or order.shop_id != shop.id:
            raise HTTPException(status_code=403, detail="Access denied to this order.")
    else:
        profile = db.scalar(select(CustomerProfile).where(CustomerProfile.user_id == user.id))
        if profile is None or order.customer_id != profile.id:
            raise HTTPException(status_code=403, detail="Access denied to this order.")
    return order


@router.get("")
def list_orders(
    status: str = Query(default=""),
    search: str = Query(default=""),
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Order).options(selectinload(Order.items))
    if user.role == "owner":
        shop = db.scalar(select(Shop).where(Shop.owner_id == user.id))
        if shop is None:
            raise HTTPException(status_code=404, detail="Shop not found.")
        stmt = stmt.where(Order.shop_id == shop.id)
    else:
        profile = db.scalar(select(CustomerProfile).where(CustomerProfile.user_id == user.id))
        if profile is None:
            raise HTTPException(status_code=404, detail="Customer profile not found.")
        stmt = stmt.where(Order.customer_id == profile.id, Order.shop_id == profile.shop_id)

    if status and status.lower() != "all":
        stmt = stmt.where(Order.status == status)

    orders = list(db.scalars(stmt.order_by(Order.id.desc()).limit(200)).all())
    results = [serialize_order(db, o.id) for o in orders]
    if search.strip():
        q = search.strip().lower()
        results = [
            o for o in results
            if q in o["order_number"].lower()
            or (o["customer_name"] and q in o["customer_name"].lower())
            or q in (o["original_message"] or "").lower()
        ]
    return {"orders": results}


@router.get("/{order_id}")
def order_detail(order_id: int, user=Depends(get_current_user), db: Session = Depends(get_db)):
    order = _get_authorized_order(db, order_id, user)
    return serialize_order(db, order.id)


@router.put("/{order_id}/items")
def edit_items(
    order_id: int,
    payload: OrderEdit,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    order = db.scalar(select(Order).where(Order.id == order_id, Order.shop_id == ctx.shop.id))
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found.")
    if order.status not in EDITABLE_STATUSES:
        raise HTTPException(status_code=409, detail="Only unconfirmed orders can be edited.")

    normalized = [item.model_dump() for item in payload.items]
    lines, warnings, subtotal_paise = build(db, ctx.shop.id, normalized)
    clarification = any(x["stock_status"] in ("unmatched", "unit_mismatch", "ambiguous") for x in lines)
    discount_paise = round(payload.discount_rupees * 100)
    tax_paise = round(payload.tax_rupees * 100)
    if discount_paise > subtotal_paise + tax_paise:
        raise HTTPException(status_code=400, detail="Discount cannot exceed subtotal plus tax.")
    total_paise = subtotal_paise + tax_paise - discount_paise

    # Replace items cleanly
    for existing_item in list(order.items):
        db.delete(existing_item)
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

    order.subtotal_paise = subtotal_paise
    order.tax_paise = tax_paise
    order.discount_paise = discount_paise
    order.total_paise = total_paise
    order.warnings_json = json.dumps(warnings, ensure_ascii=False)
    order.status = "request_submitted" if clarification else "awaiting_owner_confirmation"
    if payload.notes is not None:
        order.notes = payload.notes

    record(
        db,
        shop_id=ctx.shop.id,
        order_id=order.id,
        actor_user_id=ctx.user.id,
        event_type="items_edited",
        details={"item_count": len(lines), "total_paise": total_paise, "warnings": warnings},
    )
    db.commit()
    return serialize_order(db, order.id)


@router.post("/{order_id}/clarify")
def request_clarification(
    order_id: int,
    payload: ClarifyInput,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    order = db.scalar(select(Order).where(Order.id == order_id, Order.shop_id == ctx.shop.id))
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found.")
    if order.status in TERMINAL_STATUSES:
        raise HTTPException(status_code=409, detail="Cannot request clarification for a closed order.")

    warnings = json.loads(order.warnings_json or "[]")
    warnings.append(f"Owner question: {payload.question.strip()}")
    order.warnings_json = json.dumps(warnings, ensure_ascii=False)
    order.status = "request_submitted"

    record(
        db,
        shop_id=ctx.shop.id,
        order_id=order.id,
        actor_user_id=ctx.user.id,
        event_type="clarification_requested",
        details={"question": payload.question.strip()},
    )
    if order.customer_id:
        cust = db.get(CustomerProfile, order.customer_id)
        if cust and cust.user_id:
            create_notification(
                db,
                shop_id=ctx.shop.id,
                recipient_role="customer",
                recipient_user_id=cust.user_id,
                title=f"Clarification needed for {order.order_number}",
                message=payload.question.strip(),
                category="order_update",
                link_path="/customer/orders",
            )
    db.commit()
    return serialize_order(db, order.id)


def _confirm_order_internal(db: Session, shop: Shop, order: Order, actor_user_id: int) -> None:
    if order.status not in EDITABLE_STATUSES:
        raise HTTPException(status_code=409, detail=f"Order cannot be confirmed while status is '{order.status}'.")
    items = list(order.items)
    if not items:
        raise HTTPException(status_code=409, detail="Order has no items to confirm.")
    for item in items:
        if item.stock_status in ("unmatched", "unit_mismatch", "ambiguous"):
            raise HTTPException(status_code=409, detail="Resolve unmatched items or unit mismatches before confirming.")

    for item in items:
        if item.product_id is None:
            continue
        product = db.get(Product, item.product_id)
        if product is None or not product.active:
            raise HTTPException(status_code=409, detail=f"Product '{item.requested_product}' is no longer active.")
        adjust_stock(
            db,
            shop_id=shop.id,
            product=product,
            delta=-item.quantity,
            reason="order_confirmed",
            actor_user_id=actor_user_id,
            reference_type="order",
            reference_id=order.id,
            allow_negative=shop.negative_stock_allowed,
        )
        # Record verified sale line
        cost_total = (product.cost_price_paise * round(item.quantity)) if product.cost_price_paise is not None else None
        if product.cost_price_paise is not None:
            cost_total = round(product.cost_price_paise * item.quantity)
        db.add(
            SalesRecord(
                shop_id=shop.id,
                order_id=order.id,
                product_id=product.id,
                customer_id=order.customer_id,
                quantity=item.quantity,
                revenue_paise=item.line_total_paise or 0,
                cost_paise=cost_total,
            )
        )
        item.stock_status = "reserved"

    order.status = "confirmed"
    order.owner_decision = "confirmed"
    order.stock_reserved = True

    record(
        db,
        shop_id=shop.id,
        order_id=order.id,
        actor_user_id=actor_user_id,
        event_type="confirmed",
        details={"total_paise": order.total_paise},
    )
    if order.customer_id:
        cust = db.get(CustomerProfile, order.customer_id)
        if cust and cust.user_id:
            create_notification(
                db,
                shop_id=shop.id,
                recipient_role="customer",
                recipient_user_id=cust.user_id,
                title=f"Order {order.order_number} confirmed",
                message=f"Your order of ₹{order.total_paise / 100:,.2f} has been confirmed by {shop.name}.",
                category="order_update",
                link_path="/customer/orders",
            )


@router.post("/{order_id}/confirm")
@router.post("/{order_id}/approve")
def confirm_order(
    order_id: int,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    order = db.scalar(
        select(Order).options(selectinload(Order.items)).where(Order.id == order_id, Order.shop_id == ctx.shop.id)
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found.")

    _confirm_order_internal(db, ctx.shop, order, ctx.user.id)
    db.commit()
    return serialize_order(db, order.id)


@router.post("/{order_id}/reject")
def reject_order(
    order_id: int,
    payload: RejectInput,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    order = db.scalar(select(Order).where(Order.id == order_id, Order.shop_id == ctx.shop.id))
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found.")
    if order.status not in EDITABLE_STATUSES:
        raise HTTPException(status_code=409, detail="Only unconfirmed orders can be rejected.")

    order.status = "rejected"
    order.owner_decision = payload.reason.strip()
    record(
        db,
        shop_id=ctx.shop.id,
        order_id=order.id,
        actor_user_id=ctx.user.id,
        event_type="rejected",
        details={"reason": payload.reason.strip()},
    )
    if order.customer_id:
        cust = db.get(CustomerProfile, order.customer_id)
        if cust and cust.user_id:
            create_notification(
                db,
                shop_id=ctx.shop.id,
                recipient_role="customer",
                recipient_user_id=cust.user_id,
                title=f"Order {order.order_number} declined",
                message=payload.reason.strip(),
                category="order_update",
                link_path="/customer/orders",
            )
    db.commit()
    return serialize_order(db, order.id)


@router.patch("/{order_id}/status")
def update_order_status(
    order_id: int,
    payload: StatusInput,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    order = db.scalar(
        select(Order).options(selectinload(Order.items)).where(Order.id == order_id, Order.shop_id == ctx.shop.id)
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found.")
    if order.status in TERMINAL_STATUSES:
        raise HTTPException(status_code=409, detail=f"Order is already '{order.status}'.")

    previous = order.status
    if payload.status == "cancelled":
        # Restore stock if previously reserved
        if order.stock_reserved:
            for item in order.items:
                if item.product_id is not None:
                    product = db.get(Product, item.product_id)
                    if product:
                        adjust_stock(
                            db,
                            shop_id=ctx.shop.id,
                            product=product,
                            delta=item.quantity,
                            reason="order_cancelled_restore",
                            actor_user_id=ctx.user.id,
                            reference_type="order",
                            reference_id=order.id,
                            allow_negative=True,
                        )
            order.stock_reserved = False
        order.status = "cancelled"
    else:
        if order.status in EDITABLE_STATUSES:
            raise HTTPException(status_code=409, detail="Confirm the order before moving it to fulfillment stages.")
        order.status = payload.status

    record(
        db,
        shop_id=ctx.shop.id,
        order_id=order.id,
        actor_user_id=ctx.user.id,
        event_type="status_changed",
        details={"from": previous, "to": order.status},
    )
    if order.customer_id:
        cust = db.get(CustomerProfile, order.customer_id)
        if cust and cust.user_id:
            create_notification(
                db,
                shop_id=ctx.shop.id,
                recipient_role="customer",
                recipient_user_id=cust.user_id,
                title=f"Order {order.order_number}: {order.status.replace('_', ' ').title()}",
                message=f"Status updated from {previous.replace('_', ' ')} to {order.status.replace('_', ' ')}.",
                category="order_update",
                link_path="/customer/orders",
            )
    db.commit()
    return serialize_order(db, order.id)
