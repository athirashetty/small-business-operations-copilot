"""Invoices / billing routes with PDF generation and optional Udhaar posting."""
from __future__ import annotations

import secrets
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..db.orm_models import CreditTransaction, CustomerProfile, Invoice, Order, Shop
from ..db.session import get_db
from ..services.auth import AuthContext, get_current_user, require_owner
from ..services.notifications_service import create_notification
from ..services.pdf_service import build_invoice_pdf

router = APIRouter(prefix="/api/bills", tags=["bills"])


class BillFromOrderOptions(BaseModel):
    record_as_udhaar: bool = False
    paid_now_rupees: float = 0.0
    payment_method: str = "cash"
    notes: Optional[str] = None


def _resolve_scope(user, db: Session) -> tuple[Shop, CustomerProfile | None]:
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


def _serialize_invoice(inv: Invoice, customer: CustomerProfile | None) -> dict:
    return {
        "id": inv.id,
        "invoice_number": inv.invoice_number,
        "shop_id": inv.shop_id,
        "customer_id": inv.customer_id,
        "customer_name": customer.name if customer else "Walk-in Customer",
        "order_id": inv.order_id,
        "quotation_id": inv.quotation_id,
        "subtotal_paise": inv.subtotal_paise,
        "subtotal": inv.subtotal_paise / 100,
        "tax_paise": inv.tax_paise,
        "tax": inv.tax_paise / 100,
        "discount_paise": inv.discount_paise,
        "discount": inv.discount_paise / 100,
        "total_paise": inv.total_paise,
        "total": inv.total_paise / 100,
        "paid_paise": inv.paid_paise,
        "paid": inv.paid_paise / 100,
        "balance_due_paise": max(0, inv.total_paise - inv.paid_paise),
        "balance_due": max(0, inv.total_paise - inv.paid_paise) / 100,
        "status": inv.status,
        "notes": inv.notes,
        "issued_at": inv.issued_at.isoformat() if inv.issued_at else None,
    }


@router.get("")
def list_bills(user=Depends(get_current_user), db: Session = Depends(get_db)):
    shop, customer = _resolve_scope(user, db)
    stmt = select(Invoice).where(Invoice.shop_id == shop.id)
    if customer is not None:
        stmt = stmt.where(Invoice.customer_id == customer.id)
    rows = db.scalars(stmt.order_by(Invoice.id.desc()).limit(200)).all()
    cust_map = {
        c.id: c
        for c in db.scalars(select(CustomerProfile).where(CustomerProfile.shop_id == shop.id)).all()
    }
    return {"bills": [_serialize_invoice(inv, cust_map.get(inv.customer_id)) for inv in rows]}


@router.post("/from-order/{order_id}", status_code=status.HTTP_201_CREATED)
def generate_bill_from_order(
    order_id: int,
    options: BillFromOrderOptions = BillFromOrderOptions(),
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    order = db.scalar(
        select(Order)
        .options(selectinload(Order.items))
        .where(Order.id == order_id, Order.shop_id == ctx.shop.id)
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found.")
    if order.status in ("request_submitted", "awaiting_owner_confirmation", "rejected", "cancelled"):
        raise HTTPException(status_code=409, detail=f"Confirm the order before generating a bill (current status: {order.status}).")

    existing = db.scalar(select(Invoice).where(Invoice.order_id == order.id, Invoice.shop_id == ctx.shop.id))
    customer = db.get(CustomerProfile, order.customer_id) if order.customer_id else None
    if existing is not None:
        return _serialize_invoice(existing, customer)

    paid_paise = min(order.total_paise, max(0, round(options.paid_now_rupees * 100)))
    if not options.record_as_udhaar and paid_paise == 0:
        # Default: mark paid if walk-in cash bill without udhaar, or unpaid if udhaar requested
        inv_status = "unpaid"
    elif paid_paise >= order.total_paise:
        inv_status = "paid"
    elif paid_paise > 0:
        inv_status = "partial"
    else:
        inv_status = "unpaid"

    inv = Invoice(
        shop_id=ctx.shop.id,
        customer_id=order.customer_id,
        order_id=order.id,
        invoice_number=f"INV-{secrets.token_hex(3).upper()}",
        subtotal_paise=order.subtotal_paise,
        tax_paise=order.tax_paise,
        discount_paise=order.discount_paise,
        total_paise=order.total_paise,
        paid_paise=paid_paise,
        status=inv_status,
        notes=options.notes or order.notes,
    )
    db.add(inv)
    db.flush()

    if options.record_as_udhaar and order.customer_id is not None and order.total_paise > paid_paise:
        credit_due = order.total_paise - paid_paise
        db.add(
            CreditTransaction(
                shop_id=ctx.shop.id,
                customer_id=order.customer_id,
                invoice_id=inv.id,
                order_id=order.id,
                tx_type="credit",
                amount_paise=credit_due,
                payment_method="udhaar",
                description=f"Bill {inv.invoice_number} (Order {order.order_number})",
                created_by=ctx.user.id,
            )
        )

    if customer and customer.user_id:
        create_notification(
            db,
            shop_id=ctx.shop.id,
            recipient_role="customer",
            recipient_user_id=customer.user_id,
            title=f"Bill {inv.invoice_number} generated",
            message=f"Total ₹{inv.total_paise / 100:,.2f} · Status: {inv.status.upper()}",
            category="billing",
            link_path="/customer/quotations",
        )

    db.commit()
    db.refresh(inv)
    return _serialize_invoice(inv, customer)


@router.get("/{invoice_id}/pdf")
def download_bill_pdf(invoice_id: int, user=Depends(get_current_user), db: Session = Depends(get_db)):
    shop, auth_customer = _resolve_scope(user, db)
    inv = db.scalar(select(Invoice).where(Invoice.id == invoice_id, Invoice.shop_id == shop.id))
    if inv is None:
        raise HTTPException(status_code=404, detail="Invoice not found.")
    if auth_customer is not None and inv.customer_id != auth_customer.id:
        raise HTTPException(status_code=403, detail="Access denied to this invoice.")

    customer = db.get(CustomerProfile, inv.customer_id) if inv.customer_id else None
    order = db.scalar(select(Order).options(selectinload(Order.items)).where(Order.id == inv.order_id)) if inv.order_id else None
    items = (
        [
            {
                "product_name": it.product_name or it.requested_product,
                "quantity": it.quantity,
                "unit": it.unit,
                "unit_price_paise": it.unit_price_paise,
                "line_total_paise": it.line_total_paise,
            }
            for it in order.items
        ]
        if order
        else []
    )
    pdf_bytes = build_invoice_pdf(
        doc_number=inv.invoice_number,
        shop_name=shop.name,
        shop_address=shop.address,
        shop_phone=shop.phone,
        customer_name=customer.name if customer else "Walk-in Customer",
        customer_phone=customer.phone if customer else None,
        status_label=inv.status.upper(),
        date_label=inv.issued_at.strftime("%d %b %Y") if inv.issued_at else "",
        items=items,
        subtotal_paise=inv.subtotal_paise,
        tax_paise=inv.tax_paise,
        discount_paise=inv.discount_paise,
        total_paise=inv.total_paise,
        notes=inv.notes,
        extra_lines=[f"<b>Paid:</b> INR {inv.paid_paise / 100:,.2f} &nbsp;&nbsp; <b>Balance Due:</b> INR {max(0, inv.total_paise - inv.paid_paise) / 100:,.2f}"],
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{inv.invoice_number}.pdf"'},
    )
