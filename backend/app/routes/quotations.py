"""Quotation CRUD, customer/owner acceptance, order conversion, and PDF export."""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..db.orm_models import CustomerProfile, Order, OrderItem, Product, Quotation, QuotationItem, Shop
from ..db.session import get_db
from ..models.business import QuotationCreate
from ..services.audit import record
from ..services.auth import AuthContext, get_current_user, require_owner
from ..services.notifications_service import create_notification
from ..services.pdf_service import build_quotation_pdf

router = APIRouter(prefix="/api/quotations", tags=["quotations"])


def _resolve_user_scope(user, db: Session) -> tuple[Shop, CustomerProfile | None]:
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


def _serialize_quote(q: Quotation, customer: CustomerProfile | None) -> dict:
    return {
        "id": q.id,
        "quote_number": q.quote_number,
        "shop_id": q.shop_id,
        "customer_id": q.customer_id,
        "customer_name": customer.name if customer else "Walk-in Customer",
        "customer_phone": customer.phone if customer else None,
        "order_id": q.order_id,
        "status": q.status,
        "subtotal_paise": q.subtotal_paise,
        "subtotal": q.subtotal_paise / 100,
        "tax_rate_bps": q.tax_rate_bps,
        "tax_rate_percent": q.tax_rate_bps / 100,
        "tax_paise": q.tax_paise,
        "tax": q.tax_paise / 100,
        "discount_paise": q.discount_paise,
        "discount": q.discount_paise / 100,
        "total_paise": q.total_paise,
        "total": q.total_paise / 100,
        "notes": q.notes,
        "valid_until": q.valid_until.isoformat() if q.valid_until else None,
        "created_at": q.created_at.isoformat() if q.created_at else None,
        "items": [
            {
                "id": it.id,
                "product_id": it.product_id,
                "product_name": it.product_name,
                "quantity": it.quantity,
                "unit": it.unit,
                "unit_price_paise": it.unit_price_paise,
                "unit_price": it.unit_price_paise / 100,
                "line_total_paise": it.line_total_paise,
                "line_total": it.line_total_paise / 100,
            }
            for it in q.items
        ],
    }


@router.get("")
def list_quotations(user=Depends(get_current_user), db: Session = Depends(get_db)):
    shop, customer = _resolve_user_scope(user, db)
    stmt = select(Quotation).options(selectinload(Quotation.items)).where(Quotation.shop_id == shop.id)
    if customer is not None:
        stmt = stmt.where(Quotation.customer_id == customer.id)
    rows = db.scalars(stmt.order_by(Quotation.id.desc()).limit(150)).all()
    cust_map = {
        c.id: c
        for c in db.scalars(select(CustomerProfile).where(CustomerProfile.shop_id == shop.id)).all()
    }
    return {"quotations": [_serialize_quote(q, cust_map.get(q.customer_id)) for q in rows]}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_quotation(
    payload: QuotationCreate,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    customer = None
    if payload.customer_id is not None:
        customer = db.scalar(
            select(CustomerProfile).where(
                CustomerProfile.id == payload.customer_id,
                CustomerProfile.shop_id == ctx.shop.id,
            )
        )
        if customer is None:
            raise HTTPException(status_code=404, detail="Customer not found in this shop.")

    if payload.order_id is not None:
        order = db.scalar(
            select(Order).where(Order.id == payload.order_id, Order.shop_id == ctx.shop.id)
        )
        if order is None:
            raise HTTPException(status_code=404, detail="Order not found in this shop.")

    subtotal_paise = 0
    prepared_items: list[dict] = []
    for line in payload.items:
        product = None
        if line.product_id is not None:
            product = db.scalar(
                select(Product).where(Product.id == line.product_id, Product.shop_id == ctx.shop.id)
            )
            if product is None:
                raise HTTPException(status_code=404, detail=f"Product ID {line.product_id} not found.")
        if line.unit_price is not None:
            unit_price_paise = round(line.unit_price * 100)
        elif product is not None:
            unit_price_paise = product.selling_price_paise
        else:
            raise HTTPException(status_code=400, detail=f"Provide unit_price for custom item '{line.product_name}'.")

        line_total_paise = round(unit_price_paise * line.quantity)
        subtotal_paise += line_total_paise
        prepared_items.append({
            "product_id": product.id if product else None,
            "product_name": product.name if product else line.product_name.strip(),
            "quantity": line.quantity,
            "unit": line.unit.strip(),
            "unit_price_paise": unit_price_paise,
            "line_total_paise": line_total_paise,
        })

    tax_rate_bps = round(payload.tax_rate_percent * 100)
    tax_paise = round(subtotal_paise * tax_rate_bps / 10_000)
    discount_paise = round(payload.discount_rupees * 100)
    if discount_paise > subtotal_paise + tax_paise:
        raise HTTPException(status_code=400, detail="Discount cannot exceed subtotal plus tax.")
    total_paise = subtotal_paise + tax_paise - discount_paise

    quote = Quotation(
        shop_id=ctx.shop.id,
        customer_id=customer.id if customer else None,
        order_id=payload.order_id,
        quote_number=f"QUO-{secrets.token_hex(3).upper()}",
        status="draft",
        subtotal_paise=subtotal_paise,
        tax_rate_bps=tax_rate_bps,
        tax_paise=tax_paise,
        discount_paise=discount_paise,
        total_paise=total_paise,
        notes=payload.notes,
        valid_until=datetime.now(timezone.utc) + timedelta(days=payload.valid_days),
    )
    db.add(quote)
    db.flush()

    for it in prepared_items:
        db.add(QuotationItem(quotation_id=quote.id, **it))

    db.commit()
    quote = db.scalar(select(Quotation).options(selectinload(Quotation.items)).where(Quotation.id == quote.id))
    return _serialize_quote(quote, customer)


def _get_authorized_quote(db: Session, quote_id: int, user) -> tuple[Quotation, Shop, CustomerProfile | None]:
    shop, auth_customer = _resolve_user_scope(user, db)
    quote = db.scalar(
        select(Quotation)
        .options(selectinload(Quotation.items))
        .where(Quotation.id == quote_id, Quotation.shop_id == shop.id)
    )
    if quote is None:
        raise HTTPException(status_code=404, detail="Quotation not found.")
    if auth_customer is not None and quote.customer_id != auth_customer.id:
        raise HTTPException(status_code=403, detail="Access denied to this quotation.")
    customer = db.get(CustomerProfile, quote.customer_id) if quote.customer_id else None
    return quote, shop, customer


@router.post("/{quote_id}/send")
def send_quotation(
    quote_id: int,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    quote = db.scalar(
        select(Quotation).options(selectinload(Quotation.items)).where(Quotation.id == quote_id, Quotation.shop_id == ctx.shop.id)
    )
    if quote is None:
        raise HTTPException(status_code=404, detail="Quotation not found.")
    if quote.status not in ("draft", "sent"):
        raise HTTPException(status_code=409, detail=f"Quotation in status '{quote.status}' cannot be sent.")
    quote.status = "sent"
    customer = db.get(CustomerProfile, quote.customer_id) if quote.customer_id else None
    if customer and customer.user_id:
        create_notification(
            db,
            shop_id=ctx.shop.id,
            recipient_role="customer",
            recipient_user_id=customer.user_id,
            title=f"Quotation {quote.quote_number} received",
            message=f"{ctx.shop.name} sent a quotation of ₹{quote.total_paise / 100:,.2f} for your review.",
            category="quotation",
            link_path="/customer/quotations",
        )
    db.commit()
    return _serialize_quote(quote, customer)


@router.post("/{quote_id}/accept")
def accept_quotation(quote_id: int, user=Depends(get_current_user), db: Session = Depends(get_db)):
    quote, shop, customer = _get_authorized_quote(db, quote_id, user)
    if quote.status not in ("draft", "sent"):
        raise HTTPException(status_code=409, detail=f"Quotation cannot be accepted while '{quote.status}'.")
    quote.status = "accepted"
    create_notification(
        db,
        shop_id=shop.id,
        recipient_role="owner",
        recipient_user_id=shop.owner_id,
        title=f"Quotation {quote.quote_number} accepted",
        message=f"{customer.name if customer else 'Customer'} accepted quotation ({quote.quote_number}).",
        category="quotation",
        link_path="/owner/quotations",
    )
    db.commit()
    return _serialize_quote(quote, customer)


@router.post("/{quote_id}/reject")
def reject_quotation(quote_id: int, user=Depends(get_current_user), db: Session = Depends(get_db)):
    quote, shop, customer = _get_authorized_quote(db, quote_id, user)
    if quote.status not in ("draft", "sent"):
        raise HTTPException(status_code=409, detail=f"Quotation cannot be rejected while '{quote.status}'.")
    quote.status = "rejected"
    create_notification(
        db,
        shop_id=shop.id,
        recipient_role="owner",
        recipient_user_id=shop.owner_id,
        title=f"Quotation {quote.quote_number} declined",
        message=f"{customer.name if customer else 'Customer'} declined quotation ({quote.quote_number}).",
        category="quotation",
        link_path="/owner/quotations",
    )
    db.commit()
    return _serialize_quote(quote, customer)


@router.post("/{quote_id}/convert-to-order")
def convert_quote_to_order(
    quote_id: int,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    quote = db.scalar(
        select(Quotation)
        .options(selectinload(Quotation.items))
        .where(Quotation.id == quote_id, Quotation.shop_id == ctx.shop.id)
    )
    if quote is None:
        raise HTTPException(status_code=404, detail="Quotation not found.")
    if quote.order_id is not None:
        from .orders import serialize_order
        return serialize_order(db, quote.order_id)
    if quote.status in ("rejected", "expired"):
        raise HTTPException(status_code=409, detail=f"Cannot convert '{quote.status}' quotation to an order.")

    order = Order(
        shop_id=ctx.shop.id,
        customer_id=quote.customer_id,
        order_number=f"ORD-{secrets.token_hex(3).upper()}",
        status="awaiting_owner_confirmation",
        subtotal_paise=quote.subtotal_paise,
        tax_paise=quote.tax_paise,
        discount_paise=quote.discount_paise,
        total_paise=quote.total_paise,
        warnings_json="[]",
        notes=quote.notes,
    )
    db.add(order)
    db.flush()

    for it in quote.items:
        prod = db.get(Product, it.product_id) if it.product_id else None
        stock_status = "available"
        if prod is not None and it.quantity > prod.stock:
            stock_status = "insufficient"
        db.add(
            OrderItem(
                order_id=order.id,
                product_id=it.product_id,
                requested_product=it.product_name,
                product_name=it.product_name,
                quantity=it.quantity,
                unit=it.unit,
                unit_price_paise=it.unit_price_paise,
                cost_price_paise=prod.cost_price_paise if prod else None,
                line_total_paise=it.line_total_paise,
                stock_status=stock_status,
                confidence=1.0,
            )
        )

    quote.order_id = order.id
    if quote.status in ("draft", "sent"):
        quote.status = "accepted"

    record(
        db,
        shop_id=ctx.shop.id,
        order_id=order.id,
        actor_user_id=ctx.user.id,
        event_type="created_from_quotation",
        details={"quote_number": quote.quote_number},
    )
    db.commit()
    from .orders import serialize_order
    return serialize_order(db, order.id)


@router.get("/{quote_id}/pdf")
def download_quotation_pdf(quote_id: int, user=Depends(get_current_user), db: Session = Depends(get_db)):
    quote, shop, customer = _get_authorized_quote(db, quote_id, user)
    pdf_bytes = build_quotation_pdf(
        doc_number=quote.quote_number,
        shop_name=shop.name,
        shop_address=shop.address,
        shop_phone=shop.phone,
        customer_name=customer.name if customer else "Walk-in Customer",
        customer_phone=customer.phone if customer else None,
        status_label=quote.status.upper(),
        date_label=quote.created_at.strftime("%d %b %Y") if quote.created_at else "",
        items=[
            {
                "product_name": it.product_name,
                "quantity": it.quantity,
                "unit": it.unit,
                "unit_price_paise": it.unit_price_paise,
                "line_total_paise": it.line_total_paise,
            }
            for it in quote.items
        ],
        subtotal_paise=quote.subtotal_paise,
        tax_paise=quote.tax_paise,
        discount_paise=quote.discount_paise,
        total_paise=quote.total_paise,
        notes=quote.notes,
        extra_lines=[f"<b>Valid Until:</b> {quote.valid_until.strftime('%d %b %Y')}"] if quote.valid_until else None,
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{quote.quote_number}.pdf"'},
    )
