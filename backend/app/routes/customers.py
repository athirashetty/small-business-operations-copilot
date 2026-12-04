"""Owner customer management routes with real order & Udhaar balance computation."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from ..db.orm_models import CreditTransaction, CustomerProfile, Invoice, Order
from ..db.session import get_db
from ..models.business import CustomerCreate, CustomerUpdate
from ..services.auth import AuthContext, require_owner

router = APIRouter(prefix="/api/customers", tags=["customers"])


def compute_customer_balance_paise(db: Session, shop_id: int, customer_id: int) -> int:
    stmt = select(
        func.coalesce(
            func.sum(
                case(
                    (CreditTransaction.tx_type == "credit", CreditTransaction.amount_paise),
                    (CreditTransaction.tx_type == "payment", -CreditTransaction.amount_paise),
                    else_=CreditTransaction.amount_paise,
                )
            ),
            0,
        )
    ).where(CreditTransaction.shop_id == shop_id, CreditTransaction.customer_id == customer_id)
    return int(db.scalar(stmt) or 0)


def _serialize_customer(c: CustomerProfile, order_count: int, balance_paise: int) -> dict:
    return {
        "id": c.id,
        "shop_id": c.shop_id,
        "user_id": c.user_id,
        "is_registered": c.user_id is not None,
        "name": c.name,
        "phone": c.phone,
        "email": c.email,
        "address": c.address,
        "notes": c.notes,
        "whatsapp_opt_in": c.whatsapp_opt_in,
        "order_count": order_count,
        "udhaar_balance_paise": balance_paise,
        "udhaar_balance": balance_paise / 100,
        "created_at": c.created_at.isoformat() if c.created_at else None,
    }


@router.get("")
def list_customers(
    search: str = Query(default=""),
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    customers = list(
        db.scalars(
            select(CustomerProfile)
            .where(CustomerProfile.shop_id == ctx.shop.id)
            .order_by(CustomerProfile.name.asc())
        ).all()
    )
    if search.strip():
        q = search.strip().lower()
        customers = [
            c for c in customers
            if q in c.name.lower() or (c.phone and q in c.phone.lower()) or (c.email and q in c.email.lower())
        ]

    # Aggregate order counts and udhaar balances in two queries
    order_counts = dict(
        db.execute(
            select(Order.customer_id, func.count(Order.id))
            .where(Order.shop_id == ctx.shop.id, Order.customer_id.is_not(None))
            .group_by(Order.customer_id)
        ).all()
    )
    balances = dict(
        db.execute(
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
    )

    return {
        "customers": [
            _serialize_customer(c, int(order_counts.get(c.id, 0)), int(balances.get(c.id, 0)))
            for c in customers
        ]
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_customer(
    payload: CustomerCreate,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    clean_phone = payload.phone.strip() if payload.phone and payload.phone.strip() else None
    if clean_phone:
        existing = db.scalar(
            select(CustomerProfile).where(
                CustomerProfile.shop_id == ctx.shop.id,
                CustomerProfile.phone == clean_phone,
            )
        )
        if existing:
            raise HTTPException(status_code=409, detail="A customer with this phone number already exists in your shop.")

    c = CustomerProfile(
        shop_id=ctx.shop.id,
        name=payload.name.strip(),
        phone=clean_phone,
        email=payload.email.strip().lower() if payload.email and payload.email.strip() else None,
        address=payload.address.strip() if payload.address else None,
        notes=payload.notes.strip() if payload.notes else None,
        whatsapp_opt_in=payload.whatsapp_opt_in,
    )
    db.add(c)
    db.commit()
    db.refresh(c)
    return _serialize_customer(c, 0, 0)


@router.get("/{customer_id}")
def customer_detail(
    customer_id: int,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    c = db.scalar(
        select(CustomerProfile).where(
            CustomerProfile.id == customer_id,
            CustomerProfile.shop_id == ctx.shop.id,
        )
    )
    if c is None:
        raise HTTPException(status_code=404, detail="Customer not found.")

    orders = db.scalars(
        select(Order)
        .where(Order.shop_id == ctx.shop.id, Order.customer_id == c.id)
        .order_by(Order.id.desc())
        .limit(50)
    ).all()
    invoices = db.scalars(
        select(Invoice)
        .where(Invoice.shop_id == ctx.shop.id, Invoice.customer_id == c.id)
        .order_by(Invoice.id.desc())
        .limit(50)
    ).all()
    ledger = db.scalars(
        select(CreditTransaction)
        .where(CreditTransaction.shop_id == ctx.shop.id, CreditTransaction.customer_id == c.id)
        .order_by(CreditTransaction.id.desc())
        .limit(100)
    ).all()
    balance_paise = compute_customer_balance_paise(db, ctx.shop.id, c.id)

    return {
        "customer": _serialize_customer(c, len(orders), balance_paise),
        "orders": [
            {
                "id": o.id,
                "order_number": o.order_number,
                "status": o.status,
                "total_paise": o.total_paise,
                "total": o.total_paise / 100,
                "created_at": o.created_at.isoformat() if o.created_at else None,
            }
            for o in orders
        ],
        "invoices": [
            {
                "id": inv.id,
                "invoice_number": inv.invoice_number,
                "total_paise": inv.total_paise,
                "total": inv.total_paise / 100,
                "paid_paise": inv.paid_paise,
                "status": inv.status,
                "issued_at": inv.issued_at.isoformat() if inv.issued_at else None,
            }
            for inv in invoices
        ],
        "transactions": [
            {
                "id": tx.id,
                "tx_type": tx.tx_type,
                "amount_paise": tx.amount_paise,
                "amount": tx.amount_paise / 100,
                "payment_method": tx.payment_method,
                "description": tx.description,
                "disputed": tx.disputed,
                "dispute_note": tx.dispute_note,
                "due_date": tx.due_date.isoformat() if tx.due_date else None,
                "created_at": tx.created_at.isoformat() if tx.created_at else None,
            }
            for tx in ledger
        ],
    }


@router.patch("/{customer_id}")
def update_customer(
    customer_id: int,
    payload: CustomerUpdate,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    c = db.scalar(
        select(CustomerProfile).where(
            CustomerProfile.id == customer_id,
            CustomerProfile.shop_id == ctx.shop.id,
        )
    )
    if c is None:
        raise HTTPException(status_code=404, detail="Customer not found.")

    if payload.name is not None:
        c.name = payload.name.strip()
    if payload.phone is not None:
        c.phone = payload.phone.strip() or None
    if payload.email is not None:
        c.email = payload.email.strip().lower() or None
    if payload.address is not None:
        c.address = payload.address.strip() or None
    if payload.notes is not None:
        c.notes = payload.notes.strip() or None
    if payload.whatsapp_opt_in is not None:
        c.whatsapp_opt_in = payload.whatsapp_opt_in

    db.commit()
    db.refresh(c)
    order_count = int(
        db.scalar(select(func.count(Order.id)).where(Order.customer_id == c.id)) or 0
    )
    balance_paise = compute_customer_balance_paise(db, ctx.shop.id, c.id)
    return _serialize_customer(c, order_count, balance_paise)
