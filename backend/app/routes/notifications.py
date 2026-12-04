"""In-app notifications & smart alert generation routes."""
from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db.orm_models import Notification, Order, Product, PurchaseOrder, Shop
from ..db.session import get_db
from ..routes.customers import compute_customer_balance_paise
from ..services.auth import AuthContext, get_current_user, require_owner
from ..services.notifications_service import create_notification

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


@router.get("")
def list_notifications(user=Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "owner":
        shop = db.scalar(select(Shop).where(Shop.owner_id == user.id))
        if shop is None:
            raise HTTPException(status_code=404, detail="Shop not found.")
        rows = db.scalars(
            select(Notification)
            .where(Notification.shop_id == shop.id, Notification.recipient_role == "owner")
            .order_by(Notification.id.desc())
            .limit(80)
        ).all()
    else:
        rows = db.scalars(
            select(Notification)
            .where(Notification.recipient_user_id == user.id, Notification.recipient_role == "customer")
            .order_by(Notification.id.desc())
            .limit(80)
        ).all()

    return {
        "unread_count": sum(1 for r in rows if not r.is_read),
        "notifications": [
            {
                "id": r.id,
                "title": r.title,
                "message": r.message,
                "category": r.category,
                "is_read": r.is_read,
                "link_path": r.link_path,
                "metadata": json.loads(r.metadata_json or "{}"),
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
    }


@router.post("/{notification_id}/read")
def mark_read(notification_id: int, user=Depends(get_current_user), db: Session = Depends(get_db)):
    notif = db.get(Notification, notification_id)
    if notif is None:
        raise HTTPException(status_code=404, detail="Notification not found.")
    if user.role == "owner":
        shop = db.scalar(select(Shop).where(Shop.owner_id == user.id))
        if shop is None or notif.shop_id != shop.id or notif.recipient_role != "owner":
            raise HTTPException(status_code=403, detail="Access denied.")
    else:
        if notif.recipient_user_id != user.id:
            raise HTTPException(status_code=403, detail="Access denied.")
    notif.is_read = True
    db.commit()
    return {"id": notif.id, "is_read": True}


@router.post("/mark-all-read")
def mark_all_read(user=Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "owner":
        shop = db.scalar(select(Shop).where(Shop.owner_id == user.id))
        if shop:
            rows = db.scalars(
                select(Notification).where(
                    Notification.shop_id == shop.id,
                    Notification.recipient_role == "owner",
                    Notification.is_read.is_(False),
                )
            ).all()
            for r in rows:
                r.is_read = True
    else:
        rows = db.scalars(
            select(Notification).where(
                Notification.recipient_user_id == user.id,
                Notification.is_read.is_(False),
            )
        ).all()
        for r in rows:
            r.is_read = True
    db.commit()
    return {"message": "All notifications marked read."}


@router.post("/generate-alerts")
def generate_smart_alerts(ctx: AuthContext = Depends(require_owner), db: Session = Depends(get_db)):
    """Scan shop DB for low stock, pending requests, pending POs, and high udhaar alerts."""
    created = 0
    low_products = db.scalars(
        select(Product).where(
            Product.shop_id == ctx.shop.id,
            Product.active.is_(True),
            Product.stock <= Product.low_stock_threshold,
        )
    ).all()
    if low_products:
        names = ", ".join(p.name for p in low_products[:4])
        create_notification(
            db,
            shop_id=ctx.shop.id,
            recipient_role="owner",
            recipient_user_id=ctx.user.id,
            title=f"{len(low_products)} product(s) running low on stock",
            message=f"Restock soon: {names}{'...' if len(low_products) > 4 else ''}.",
            category="low_stock",
            link_path="/owner/inventory",
        )
        created += 1

    pending_orders = db.scalars(
        select(Order).where(
            Order.shop_id == ctx.shop.id,
            Order.status.in_(["request_submitted", "awaiting_owner_confirmation"]),
        )
    ).all()
    if pending_orders:
        create_notification(
            db,
            shop_id=ctx.shop.id,
            recipient_role="owner",
            recipient_user_id=ctx.user.id,
            title=f"{len(pending_orders)} pending order(s) awaiting confirmation",
            message="Review incoming customer requests and confirm inventory.",
            category="pending_orders",
            link_path="/owner/requests",
        )
        created += 1

    pending_pos = db.scalars(
        select(PurchaseOrder).where(
            PurchaseOrder.shop_id == ctx.shop.id,
            PurchaseOrder.status.in_(["draft", "pending_approval", "sent"]),
        )
    ).all()
    if pending_pos:
        create_notification(
            db,
            shop_id=ctx.shop.id,
            recipient_role="owner",
            recipient_user_id=ctx.user.id,
            title=f"{len(pending_pos)} open supplier purchase order(s)",
            message="Track and receive incoming supplier deliveries.",
            category="supplier",
            link_path="/owner/purchase-orders",
        )
        created += 1

    db.commit()
    return {"alerts_generated": created}
