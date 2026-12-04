"""Inventory health and restock urgency assistant."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.db.orm_models import Product, SalesRecord


def analyze_inventory(db: Session, shop_id: int) -> dict:
    now = datetime.now(timezone.utc)
    since_14d = now - timedelta(days=14)
    products = list(
        db.scalars(select(Product).where(Product.shop_id == shop_id, Product.active.is_(True))).all()
    )
    sales = list(
        db.scalars(
            select(SalesRecord).where(SalesRecord.shop_id == shop_id, SalesRecord.sold_at >= since_14d)
        ).all()
    )

    qty_14d: dict[int, float] = {}
    for s in sales:
        if s.product_id:
            qty_14d[s.product_id] = qty_14d.get(s.product_id, 0.0) + s.quantity

    items = []
    for p in products:
        daily_rate = qty_14d.get(p.id, 0.0) / 14.0
        days_left = round(p.stock / daily_rate, 1) if daily_rate > 0 else None
        suggested_reorder = max(0.0, round((daily_rate * 10.0) - p.stock, 1)) if daily_rate > 0 else (
            max(0.0, round((p.low_stock_threshold * 2) - p.stock, 1)) if p.stock <= p.low_stock_threshold else 0.0
        )
        items.append({
            "product_id": p.id,
            "product_name": p.name,
            "category": p.category,
            "unit": p.unit,
            "current_stock": p.stock,
            "low_stock_threshold": p.low_stock_threshold,
            "daily_consumption": round(daily_rate, 2),
            "estimated_days_to_stockout": days_left,
            "suggested_reorder_qty": suggested_reorder,
            "needs_restock": p.stock <= p.low_stock_threshold or (days_left is not None and days_left <= 5),
        })

    items.sort(key=lambda x: (not x["needs_restock"], x["estimated_days_to_stockout"] or 9999, x["current_stock"]))
    return {
        "inventory_items": items,
        "restock_count": sum(1 for x in items if x["needs_restock"]),
    }
