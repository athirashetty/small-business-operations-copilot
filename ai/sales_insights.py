"""Sales analytics & natural-language business Q&A grounded strictly in database records."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.db.orm_models import AIInteraction, CustomerProfile, Order, Product, SalesRecord, Shop
from backend.app.routes.customers import compute_customer_balance_paise
from backend.app.routes.reports import _compute_shop_metrics

from .gemini_client import generate_text
from .multilingual import normalize_assistant_language

PROMPT_PATH = Path(__file__).resolve().parent / "prompts" / "business_assistant.txt"


def build_sales_insights(db: Session, shop: Shop) -> dict[str, Any]:
    metrics = _compute_shop_metrics(db, shop.id, days=30)
    products = list(
        db.scalars(select(Product).where(Product.shop_id == shop.id, Product.active.is_(True))).all()
    )
    perf_ids = {p["product_id"] for p in metrics["product_performance"]}
    slow_moving = [
        {"product_id": p.id, "product_name": p.name, "stock": p.stock, "unit": p.unit}
        for p in products
        if p.id not in perf_ids and p.stock > 0
    ]

    customers = list(db.scalars(select(CustomerProfile).where(CustomerProfile.shop_id == shop.id)).all())
    orders = list(db.scalars(select(Order).where(Order.shop_id == shop.id)).all())
    cust_orders: dict[int, int] = {}
    for o in orders:
        if o.customer_id:
            cust_orders[o.customer_id] = cust_orders.get(o.customer_id, 0) + 1
    frequent_customers = sorted(
        [
            {"customer_id": c.id, "name": c.name, "orders": cust_orders.get(c.id, 0)}
            for c in customers
            if cust_orders.get(c.id, 0) > 0
        ],
        key=lambda x: x["orders"],
        reverse=True,
    )[:5]

    unpaid_customers = []
    for c in customers:
        bal = compute_customer_balance_paise(db, shop.id, c.id)
        if bal > 0:
            unpaid_customers.append({"customer_id": c.id, "name": c.name, "phone": c.phone, "balance": bal / 100})
    unpaid_customers.sort(key=lambda x: x["balance"], reverse=True)

    recommendations = []
    if metrics["low_stock_count"] > 0:
        recommendations.append(
            f"Restock {metrics['low_stock_count']} low-stock product(s) to avoid missed customer orders."
        )
    if unpaid_customers:
        recommendations.append(
            f"Follow up on ₹{metrics['outstanding_udhaar']:,.2f} outstanding Udhaar across {len(unpaid_customers)} customer(s)."
        )
    if slow_moving:
        recommendations.append(
            f"Consider bundling or promoting {len(slow_moving)} slow-moving item(s) such as {slow_moving[0]['product_name']}."
        )
    if not recommendations:
        recommendations.append("Operations look balanced. Keep recording orders and stock updates for sharper insights.")

    return {
        "metrics": metrics,
        "best_selling": metrics["product_performance"][:5],
        "slow_moving": slow_moving[:10],
        "frequent_customers": frequent_customers,
        "unpaid_customers": unpaid_customers[:10],
        "recommendations": recommendations,
    }


def answer_business_question(
    *,
    db: Session,
    shop: Shop,
    user_id: int,
    question: str,
    language: str = "en",
) -> dict[str, Any]:
    lang = normalize_assistant_language(language)
    insights = build_sales_insights(db, shop)
    metrics = insights["metrics"]

    context = {
        "shop_name": shop.name,
        "today_revenue_inr": metrics["today_revenue"],
        "this_week_revenue_inr": metrics["this_week_revenue"],
        "prev_week_revenue_inr": metrics["prev_week_revenue"],
        "total_revenue_inr": metrics["total_revenue"],
        "total_orders": metrics["total_orders"],
        "pending_orders": metrics["pending_orders"],
        "outstanding_udhaar_inr": metrics["outstanding_udhaar"],
        "low_stock_products": metrics["low_stock_products"],
        "best_selling": insights["best_selling"],
        "slow_moving": insights["slow_moving"],
        "frequent_customers": insights["frequent_customers"],
        "unpaid_customers": insights["unpaid_customers"],
    }

    system_prompt = PROMPT_PATH.read_text(encoding="utf-8") if PROMPT_PATH.exists() else ""
    ai_answer = generate_text(
        system_prompt,
        json.dumps({"language": lang, "question": question, "verified_shop_data": context}, ensure_ascii=False),
    )
    used_gemini = ai_answer is not None

    if not ai_answer:
        q = question.lower()
        if any(k in q for k in ("today", "revenue", "sell", "sales", "month", "week")):
            top_line = (
                f"Top seller: {insights['best_selling'][0]['product_name']} (₹{insights['best_selling'][0]['revenue']:,.2f})."
                if insights["best_selling"]
                else "No confirmed product sales recorded yet."
            )
            ai_answer = (
                f"Verified shop sales for {shop.name}:\n"
                f"• Today's revenue: ₹{metrics['today_revenue']:,.2f}\n"
                f"• Last 7 days: ₹{metrics['this_week_revenue']:,.2f} (previous 7 days: ₹{metrics['prev_week_revenue']:,.2f})\n"
                f"• Total recorded revenue: ₹{metrics['total_revenue']:,.2f} across {metrics['confirmed_orders']} confirmed orders.\n"
                f"{top_line}"
            )
        elif any(k in q for k in ("restock", "low stock", "inventory", "stock")):
            if metrics["low_stock_products"]:
                items_str = ", ".join(
                    f"{p['name']} ({p['stock']:g} {p['unit']} left)" for p in metrics["low_stock_products"][:6]
                )
                ai_answer = f"Verified low-stock items needing restock: {items_str}."
            else:
                ai_answer = "All active products are currently above their low-stock thresholds."
        elif any(k in q for k in ("udhaar", "credit", "paid", "payment", "pending", "due")):
            if insights["unpaid_customers"]:
                due_str = ", ".join(
                    f"{c['name']} (₹{c['balance']:,.2f})" for c in insights["unpaid_customers"][:6]
                )
                ai_answer = f"Total outstanding Udhaar: ₹{metrics['outstanding_udhaar']:,.2f}. Pending customers: {due_str}."
            else:
                ai_answer = "There is currently ₹0.00 in outstanding Udhaar."
        elif any(k in q for k in ("slow", "not selling", "promote")):
            if insights["slow_moving"]:
                names = ", ".join(p["product_name"] for p in insights["slow_moving"][:6])
                ai_answer = f"Products with zero recent sales in the last 30 days: {names}. Consider bundling or counter display promotions."
            else:
                ai_answer = "All active stocked products have recorded sales activity."
        elif any(k in q for k in ("regular", "frequent", "customer")):
            if insights["frequent_customers"]:
                custs = ", ".join(f"{c['name']} ({c['orders']} orders)" for c in insights["frequent_customers"])
                ai_answer = f"Your most frequent customers: {custs}."
            else:
                ai_answer = f"You have {metrics['total_customers']} customer(s) in your directory; no repeat orders recorded yet."
        else:
            ai_answer = (
                f"{shop.name} summary (verified database records): Today's revenue ₹{metrics['today_revenue']:,.2f}, "
                f"{metrics['pending_orders']} pending order(s), ₹{metrics['outstanding_udhaar']:,.2f} outstanding Udhaar, "
                f"and {metrics['low_stock_count']} low-stock product(s). "
                f"Recommendation: {insights['recommendations'][0]}"
            )

    result = {
        "answer": ai_answer,
        "language": lang,
        "used_gemini": used_gemini,
        "data": context,
        "recommendations": insights["recommendations"],
    }
    db.add(
        AIInteraction(
            shop_id=shop.id,
            user_id=user_id,
            role="owner",
            feature="business_chat",
            language=lang,
            prompt_text=question,
            response_json=json.dumps({"answer": ai_answer, "used_gemini": used_gemini}, ensure_ascii=False),
            used_gemini=used_gemini,
        )
    )
    db.commit()
    return result
