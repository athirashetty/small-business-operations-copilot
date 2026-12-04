"""Udhaar (credit ledger) and payment routes with verified transaction-summed balances."""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from ..db.orm_models import CreditTransaction, CustomerProfile, Invoice, Shop
from ..db.session import get_db
from ..models.business import CreditOrPaymentCreate, DisputeInput
from ..services.auth import AuthContext, require_customer, require_owner
from ..services.notifications_service import create_notification
from .customers import compute_customer_balance_paise

router = APIRouter(tags=["udhaar"])


def _serialize_tx(tx: CreditTransaction, customer_name: str | None = None) -> dict:
    return {
        "id": tx.id,
        "shop_id": tx.shop_id,
        "customer_id": tx.customer_id,
        "customer_name": customer_name,
        "invoice_id": tx.invoice_id,
        "order_id": tx.order_id,
        "tx_type": tx.tx_type,
        "amount_paise": tx.amount_paise,
        "amount": tx.amount_paise / 100,
        "payment_method": tx.payment_method,
        "description": tx.description,
        "due_date": tx.due_date.isoformat() if tx.due_date else None,
        "disputed": tx.disputed,
        "dispute_note": tx.dispute_note,
        "created_at": tx.created_at.isoformat() if tx.created_at else None,
    }


@router.get("/api/udhaar/summary")
def owner_udhaar_summary(ctx: AuthContext = Depends(require_owner), db: Session = Depends(get_db)):
    customers = list(
        db.scalars(
            select(CustomerProfile).where(CustomerProfile.shop_id == ctx.shop.id).order_by(CustomerProfile.name.asc())
        ).all()
    )
    cust_map = {c.id: c for c in customers}

    rows = db.execute(
        select(
            CreditTransaction.customer_id,
            func.coalesce(
                func.sum(
                    case(
                        (CreditTransaction.tx_type == "credit", CreditTransaction.amount_paise),
                        (CreditTransaction.tx_type == "payment", -CreditTransaction.amount_paise),
                        else_=CreditTransaction.amount_paise,
                    )
                ),
                0,
            ),
        )
        .where(CreditTransaction.shop_id == ctx.shop.id)
        .group_by(CreditTransaction.customer_id)
    ).all()

    customer_balances = []
    total_outstanding_paise = 0
    for cid, bal in rows:
        bal_int = int(bal or 0)
        cust = cust_map.get(cid)
        if not cust:
            continue
        if bal_int > 0:
            total_outstanding_paise += bal_int
        customer_balances.append({
            "customer_id": cid,
            "customer_name": cust.name,
            "phone": cust.phone,
            "whatsapp_opt_in": cust.whatsapp_opt_in,
            "balance_paise": bal_int,
            "balance": bal_int / 100,
        })
    customer_balances.sort(key=lambda x: x["balance_paise"], reverse=True)

    now = datetime.now(timezone.utc)
    overdue_txs = db.scalars(
        select(CreditTransaction)
        .where(
            CreditTransaction.shop_id == ctx.shop.id,
            CreditTransaction.tx_type == "credit",
            CreditTransaction.due_date.is_not(None),
            CreditTransaction.due_date < now,
        )
        .order_by(CreditTransaction.due_date.asc())
        .limit(50)
    ).all()

    recent_txs = db.scalars(
        select(CreditTransaction)
        .where(CreditTransaction.shop_id == ctx.shop.id)
        .order_by(CreditTransaction.id.desc())
        .limit(100)
    ).all()

    return {
        "total_outstanding_paise": total_outstanding_paise,
        "total_outstanding": total_outstanding_paise / 100,
        "customer_balances": customer_balances,
        "overdue": [
            _serialize_tx(tx, cust_map[tx.customer_id].name if tx.customer_id in cust_map else None)
            for tx in overdue_txs
            if compute_customer_balance_paise(db, ctx.shop.id, tx.customer_id) > 0
        ],
        "transactions": [
            _serialize_tx(tx, cust_map[tx.customer_id].name if tx.customer_id in cust_map else None)
            for tx in recent_txs
        ],
    }


@router.get("/api/udhaar/customers/{customer_id}/ledger")
def owner_customer_ledger(
    customer_id: int,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    cust = db.scalar(
        select(CustomerProfile).where(
            CustomerProfile.id == customer_id,
            CustomerProfile.shop_id == ctx.shop.id,
        )
    )
    if cust is None:
        raise HTTPException(status_code=404, detail="Customer not found.")
    txs = db.scalars(
        select(CreditTransaction)
        .where(CreditTransaction.shop_id == ctx.shop.id, CreditTransaction.customer_id == cust.id)
        .order_by(CreditTransaction.id.desc())
    ).all()
    bal = compute_customer_balance_paise(db, ctx.shop.id, cust.id)
    return {
        "customer_id": cust.id,
        "customer_name": cust.name,
        "balance_paise": bal,
        "balance": bal / 100,
        "transactions": [_serialize_tx(tx, cust.name) for tx in txs],
    }


def _record_ledger_tx(
    db: Session,
    *,
    ctx: AuthContext,
    payload: CreditOrPaymentCreate,
    tx_type: str,
) -> dict:
    cust = db.scalar(
        select(CustomerProfile).where(
            CustomerProfile.id == payload.customer_id,
            CustomerProfile.shop_id == ctx.shop.id,
        )
    )
    if cust is None:
        raise HTTPException(status_code=404, detail="Customer not found in your shop.")

    amount_paise = round(payload.amount * 100)
    if amount_paise <= 0:
        raise HTTPException(status_code=400, detail="Amount must be greater than zero.")

    if payload.invoice_id is not None:
        inv = db.scalar(
            select(Invoice).where(Invoice.id == payload.invoice_id, Invoice.shop_id == ctx.shop.id)
        )
        if inv is None:
            raise HTTPException(status_code=404, detail="Invoice not found.")
        if tx_type == "payment":
            inv.paid_paise = min(inv.total_paise, inv.paid_paise + amount_paise)
            inv.status = "paid" if inv.paid_paise >= inv.total_paise else "partial"

    tx = CreditTransaction(
        shop_id=ctx.shop.id,
        customer_id=cust.id,
        invoice_id=payload.invoice_id,
        order_id=payload.order_id,
        tx_type=tx_type,
        amount_paise=amount_paise,
        payment_method=payload.payment_method,
        description=payload.description.strip(),
        due_date=payload.due_date,
        created_by=ctx.user.id,
    )
    db.add(tx)
    db.flush()

    new_balance = compute_customer_balance_paise(db, ctx.shop.id, cust.id)
    if cust.user_id:
        title = (
            f"Udhaar recorded: ₹{amount_paise / 100:,.2f}"
            if tx_type == "credit"
            else f"Payment received: ₹{amount_paise / 100:,.2f}"
        )
        create_notification(
            db,
            shop_id=ctx.shop.id,
            recipient_role="customer",
            recipient_user_id=cust.user_id,
            title=title,
            message=f"{payload.description.strip()} · Updated balance: ₹{new_balance / 100:,.2f}",
            category="udhaar",
            link_path="/customer/payments",
        )

    db.commit()
    db.refresh(tx)
    return {
        "transaction": _serialize_tx(tx, cust.name),
        "updated_balance_paise": new_balance,
        "updated_balance": new_balance / 100,
    }


@router.post("/api/udhaar/credit", status_code=status.HTTP_201_CREATED)
def add_credit(
    payload: CreditOrPaymentCreate,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return _record_ledger_tx(db, ctx=ctx, payload=payload, tx_type="credit")


@router.post("/api/udhaar/payment", status_code=status.HTTP_201_CREATED)
def record_payment(
    payload: CreditOrPaymentCreate,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return _record_ledger_tx(db, ctx=ctx, payload=payload, tx_type="payment")


@router.get("/api/customer/udhaar")
def customer_own_udhaar(ctx: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    assert ctx.customer_profile is not None
    bal = compute_customer_balance_paise(db, ctx.shop.id, ctx.customer_profile.id)
    txs = db.scalars(
        select(CreditTransaction)
        .where(
            CreditTransaction.shop_id == ctx.shop.id,
            CreditTransaction.customer_id == ctx.customer_profile.id,
        )
        .order_by(CreditTransaction.id.desc())
        .limit(150)
    ).all()
    total_credit = sum(t.amount_paise for t in txs if t.tx_type == "credit")
    total_paid = sum(t.amount_paise for t in txs if t.tx_type == "payment")
    return {
        "balance_paise": bal,
        "balance": bal / 100,
        "total_credit_paise": total_credit,
        "total_paid_paise": total_paid,
        "transactions": [_serialize_tx(tx, ctx.customer_profile.name) for tx in txs],
    }


@router.post("/api/customer/udhaar/{tx_id}/dispute")
def customer_dispute_tx(
    tx_id: int,
    payload: DisputeInput,
    ctx: AuthContext = Depends(require_customer),
    db: Session = Depends(get_db),
):
    assert ctx.customer_profile is not None
    tx = db.scalar(
        select(CreditTransaction).where(
            CreditTransaction.id == tx_id,
            CreditTransaction.shop_id == ctx.shop.id,
            CreditTransaction.customer_id == ctx.customer_profile.id,
        )
    )
    if tx is None:
        raise HTTPException(status_code=404, detail="Transaction not found.")

    tx.disputed = True
    tx.dispute_note = payload.reason.strip()
    create_notification(
        db,
        shop_id=ctx.shop.id,
        recipient_role="owner",
        recipient_user_id=ctx.shop.owner_id,
        title=f"Udhaar entry flagged by {ctx.customer_profile.name}",
        message=f"Amount ₹{tx.amount_paise / 100:,.2f} ({tx.description}): {payload.reason.strip()}",
        category="udhaar_dispute",
        link_path="/owner/payments",
    )
    db.commit()
    return _serialize_tx(tx, ctx.customer_profile.name)
