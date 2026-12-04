"""7-day demand forecasting and festival-aware seasonal prediction."""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.db.orm_models import Product, SalesRecord

# Major Indian festivals with typical category multipliers (used transparently with historical data).
FESTIVAL_CALENDAR: list[dict[str, Any]] = [
    {"name": "Pongal / Makar Sankranti", "month": 1, "day": 14, "boost_categories": {"Grains": 1.35, "Essentials": 1.25, "Dairy": 1.2}},
    {"name": "Ugadi / Gudi Padwa", "month": 3, "day": 30, "boost_categories": {"Grains": 1.3, "Essentials": 1.25, "Pulses": 1.25}},
    {"name": "Eid-ul-Fitr", "month": 3, "day": 31, "boost_categories": {"Dairy": 1.35, "Grains": 1.3, "Essentials": 1.25, "Snacks": 1.3}},
    {"name": "Onam", "month": 9, "day": 5, "boost_categories": {"Grains": 1.4, "Pulses": 1.3, "Essentials": 1.25}},
    {"name": "Ganesh Chaturthi", "month": 9, "day": 7, "boost_categories": {"Snacks": 1.35, "Dairy": 1.25, "Essentials": 1.2}},
    {"name": "Navratri", "month": 10, "day": 3, "boost_categories": {"Dairy": 1.3, "Grains": 1.2, "Snacks": 1.25}},
    {"name": "Diwali", "month": 10, "day": 21, "boost_categories": {"Essentials": 1.4, "Snacks": 1.45, "Dairy": 1.3, "Beverages": 1.25}},
    {"name": "Christmas", "month": 12, "day": 25, "boost_categories": {"Dairy": 1.25, "Snacks": 1.35, "Beverages": 1.3}},
]


def get_upcoming_festivals(today: date | None = None, horizon_days: int = 35) -> list[dict[str, Any]]:
    ref = today or datetime.now(timezone.utc).date()
    upcoming = []
    for fest in FESTIVAL_CALENDAR:
        for year_offset in (0, 1):
            try:
                fdate = date(ref.year + year_offset, fest["month"], fest["day"])
            except ValueError:
                continue
            delta = (fdate - ref).days
            if 0 <= delta <= horizon_days:
                upcoming.append({
                    "name": fest["name"],
                    "date": fdate.isoformat(),
                    "days_away": delta,
                    "boost_categories": fest["boost_categories"],
                })
    upcoming.sort(key=lambda x: x["days_away"])
    return upcoming


def generate_7day_forecast(db: Session, shop_id: int) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    since_28d = now - timedelta(days=28)
    since_7d = now - timedelta(days=7)

    products = list(
        db.scalars(select(Product).where(Product.shop_id == shop_id, Product.active.is_(True))).all()
    )
    sales = list(
        db.scalars(
            select(SalesRecord).where(SalesRecord.shop_id == shop_id, SalesRecord.sold_at >= since_28d)
        ).all()
    )

    qty_28d: dict[int, float] = {}
    qty_7d: dict[int, float] = {}
    for s in sales:
        if not s.product_id:
            continue
        qty_28d[s.product_id] = qty_28d.get(s.product_id, 0.0) + s.quantity
        sold_at = s.sold_at
        if sold_at and sold_at.tzinfo is None:
            sold_at = sold_at.replace(tzinfo=timezone.utc)
        if sold_at and sold_at >= since_7d:
            qty_7d[s.product_id] = qty_7d.get(s.product_id, 0.0) + s.quantity

    upcoming_festivals = get_upcoming_festivals(now.date(), horizon_days=30)
    active_festival = upcoming_festivals[0] if upcoming_festivals else None

    total_sales_records = len(sales)
    data_sufficient = total_sales_records >= 5

    forecasts = []
    for p in products:
        hist_28 = qty_28d.get(p.id, 0.0)
        hist_7 = qty_7d.get(p.id, 0.0)
        # Weighted average of recent 7-day pace and 28-day weekly average
        avg_weekly_28 = hist_28 / 4.0
        baseline_7d = (0.6 * hist_7 + 0.4 * avg_weekly_28) if (hist_7 > 0 or avg_weekly_28 > 0) else 0.0

        seasonal_factor = 1.0
        fest_note = ""
        if active_festival:
            seasonal_factor = float(active_festival["boost_categories"].get(p.category, 1.05))
            if seasonal_factor > 1.05:
                fest_note = f" Includes {int((seasonal_factor - 1) * 100)}% seasonal uplift for {active_festival['name']} ({active_festival['date']})."

        predicted_7d = round(baseline_7d * seasonal_factor, 1)
        suggested_restock = max(0.0, round(predicted_7d - p.stock, 1))
        if p.stock <= p.low_stock_threshold and suggested_restock == 0:
            suggested_restock = max(0.0, round(p.low_stock_threshold * 2 - p.stock, 1))

        if hist_28 >= 5:
            confidence = 0.82
            explanation = (
                f"Based on {hist_7:g} {p.unit} sold in the last 7 days and {hist_28:g} {p.unit} over 28 days.{fest_note}"
            )
        elif hist_28 > 0:
            confidence = 0.55
            explanation = (
                f"Limited historical sales ({hist_28:g} {p.unit} in 28 days). Forecast is indicative only.{fest_note}"
            )
        else:
            confidence = 0.25
            explanation = (
                f"Insufficient historical sales data for {p.name}; showing threshold-based buffer only.{fest_note}"
            )

        forecasts.append({
            "product_id": p.id,
            "product_name": p.name,
            "category": p.category,
            "unit": p.unit,
            "current_stock": p.stock,
            "expected_7d_demand": predicted_7d,
            "suggested_restock_qty": suggested_restock,
            "confidence": confidence,
            "explanation": explanation,
        })

    forecasts.sort(key=lambda x: (x["suggested_restock_qty"], x["expected_7d_demand"]), reverse=True)
    return {
        "horizon_days": 7,
        "data_sufficient": data_sufficient,
        "sales_records_analyzed": total_sales_records,
        "disclaimer": (
            "Forecasts combine recorded shop sales with upcoming regional festival dates."
            if data_sufficient
            else "Insufficient historical sales data for high-confidence forecasting; predictions are indicative estimates only."
        ),
        "upcoming_festivals": upcoming_festivals,
        "forecasts": forecasts,
    }
