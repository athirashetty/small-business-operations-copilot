"""Business Health score and executive summary built strictly from verified shop data."""
from __future__ import annotations

from sqlalchemy.orm import Session

from backend.app.db.orm_models import Shop

from .sales_insights import build_sales_insights


def compute_business_health(db: Session, shop: Shop) -> dict:
    insights = build_sales_insights(db, shop)
    metrics = insights["metrics"]

    score = 75
    factors = []

    if metrics["low_stock_count"] == 0:
        score += 10
        factors.append({"area": "Inventory", "status": "healthy", "detail": "No low-stock items detected."})
    else:
        penalty = min(20, metrics["low_stock_count"] * 4)
        score -= penalty
        factors.append({
            "area": "Inventory",
            "status": "attention",
            "detail": f"{metrics['low_stock_count']} product(s) at or below low-stock threshold.",
        })

    if metrics["pending_orders"] <= 3:
        score += 5
        factors.append({"area": "Order Queue", "status": "healthy", "detail": f"{metrics['pending_orders']} pending order(s)."})
    else:
        score -= 10
        factors.append({"area": "Order Queue", "status": "attention", "detail": f"{metrics['pending_orders']} orders awaiting owner confirmation."})

    if metrics["outstanding_udhaar"] == 0:
        score += 10
        factors.append({"area": "Udhaar Collection", "status": "healthy", "detail": "No pending customer credit balances."})
    elif metrics["total_revenue"] > 0 and metrics["outstanding_udhaar"] > metrics["total_revenue"] * 0.5:
        score -= 15
        factors.append({
            "area": "Udhaar Collection",
            "status": "warning",
            "detail": f"Outstanding Udhaar (₹{metrics['outstanding_udhaar']:,.2f}) is high relative to recorded revenue.",
        })
    else:
        factors.append({
            "area": "Udhaar Collection",
            "status": "moderate",
            "detail": f"₹{metrics['outstanding_udhaar']:,.2f} Udhaar receivable across {len(insights['unpaid_customers'])} customer(s).",
        })

    score = max(10, min(100, score))
    band = "Strong" if score >= 80 else ("Moderate" if score >= 55 else "Needs Attention")

    return {
        "health_score": score,
        "health_band": band,
        "factors": factors,
        "metrics": metrics,
        "best_selling": insights["best_selling"],
        "slow_moving": insights["slow_moving"],
        "recommendations": insights["recommendations"],
    }
