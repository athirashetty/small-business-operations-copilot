"""Real-DB Dashboards, Reports, Analytics, CSV and PDF exports."""
from __future__ import annotations

import csv
import io
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from ..db.orm_models import (
    CreditTransaction,
    CustomerProfile,
    Invoice,
    Order,
    OrderItem,
    Product,
    PurchaseOrder,
    Quotation,
    SalesRecord,
)
from ..db.session import get_db
from ..routes.customers import compute_customer_balance_paise
from ..services.auth import AuthContext, require_customer, require_owner
from ..services.pdf_service import build_report_pdf

router = APIRouter(tags=["reports"])

CONFIRMED_OR_LATER = ("confirmed", "preparing", "ready", "dispatched", "completed")


def _compute_shop_metrics(
    db: Session,
    shop_id: int,
    *,
    days: int = 30,
    product_id: Optional[int] = None,
    customer_id: Optional[int] = None,
) -> dict:
    now = datetime.now(timezone.utc)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    since = now - timedelta(days=days)

    orders_stmt = select(Order).where(Order.shop_id == shop_id)
    if customer_id is not None:
        orders_stmt = orders_stmt.where(Order.customer_id == customer_id)
    all_orders = list(db.scalars(orders_stmt).all())

    confirmed_orders = [o for o in all_orders if o.status in CONFIRMED_OR_LATER]
    pending_orders = [o for o in all_orders if o.status in ("request_submitted", "awaiting_owner_confirmation")]
    completed_orders = [o for o in all_orders if o.status == "completed"]

    total_revenue_paise = sum(o.total_paise for o in confirmed_orders)
    today_revenue_paise = 0
    for o in confirmed_orders:
        created = o.created_at
        if created and created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        if created and created >= today_start:
            today_revenue_paise += o.total_paise

    # 7-day sales chart from confirmed orders
    daily_map: dict[str, int] = {}
    for i in range(6, -1, -1):
        d = (now - timedelta(days=i)).strftime("%d %b")
        daily_map[d] = 0
    for o in confirmed_orders:
        created = o.created_at
        if created and created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        if created and created >= (now - timedelta(days=7)):
            label = created.strftime("%d %b")
            if label in daily_map:
                daily_map[label] += o.total_paise

    # Weekly vs previous week comparison
    this_week_paise = 0
    prev_week_paise = 0
    for o in confirmed_orders:
        created = o.created_at
        if created and created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        if not created:
            continue
        if created >= now - timedelta(days=7):
            this_week_paise += o.total_paise
        elif created >= now - timedelta(days=14):
            prev_week_paise += o.total_paise

    products = list(
        db.scalars(select(Product).where(Product.shop_id == shop_id, Product.active.is_(True))).all()
    )
    low_stock = [p for p in products if p.stock <= p.low_stock_threshold]
    out_of_stock = [p for p in products if p.stock <= 0]
    inventory_value_paise = sum(
        round((p.cost_price_paise if p.cost_price_paise is not None else p.selling_price_paise) * max(0.0, p.stock))
        for p in products
    )

    total_customers = int(
        db.scalar(select(func.count(CustomerProfile.id)).where(CustomerProfile.shop_id == shop_id)) or 0
    )

    # Udhaar outstanding & payments collected
    bal_rows = db.execute(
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
        .where(CreditTransaction.shop_id == shop_id)
        .group_by(CreditTransaction.customer_id)
    ).all()
    outstanding_udhaar_paise = sum(max(0, int(b or 0)) for _, b in bal_rows)
    payments_collected_paise = int(
        db.scalar(
            select(func.coalesce(func.sum(CreditTransaction.amount_paise), 0)).where(
                CreditTransaction.shop_id == shop_id,
                CreditTransaction.tx_type == "payment",
            )
        )
        or 0
    )

    # SalesRecord breakdown for product performance & profit
    sales_stmt = select(SalesRecord).where(SalesRecord.shop_id == shop_id, SalesRecord.sold_at >= since)
    if product_id is not None:
        sales_stmt = sales_stmt.where(SalesRecord.product_id == product_id)
    if customer_id is not None:
        sales_stmt = sales_stmt.where(SalesRecord.customer_id == customer_id)
    sales_rows = list(db.scalars(sales_stmt).all())

    prod_map = {p.id: p for p in products}
    perf: dict[int, dict] = {}
    known_profit_paise = 0
    has_cost_data = False
    for sr in sales_rows:
        if sr.cost_paise is not None:
            has_cost_data = True
            known_profit_paise += sr.revenue_paise - sr.cost_paise
        if sr.product_id is None:
            continue
        p = prod_map.get(sr.product_id)
        entry = perf.setdefault(sr.product_id, {
            "product_id": sr.product_id,
            "product_name": p.name if p else f"Product #{sr.product_id}",
            "quantity_sold": 0.0,
            "revenue_paise": 0,
            "cost_paise": 0,
            "has_cost": True,
        })
        entry["quantity_sold"] += sr.quantity
        entry["revenue_paise"] += sr.revenue_paise
        if sr.cost_paise is not None:
            entry["cost_paise"] += sr.cost_paise
        else:
            entry["has_cost"] = False

    product_performance = sorted(perf.values(), key=lambda x: x["revenue_paise"], reverse=True)
    for row in product_performance:
        row["revenue"] = row["revenue_paise"] / 100
        row["profit"] = (row["revenue_paise"] - row["cost_paise"]) / 100 if row["has_cost"] else None

    supplier_spend_paise = int(
        db.scalar(
            select(func.coalesce(func.sum(PurchaseOrder.total_paise), 0)).where(
                PurchaseOrder.shop_id == shop_id,
                PurchaseOrder.status.in_(["approved", "sent", "partially_received", "received"]),
            )
        )
        or 0
    )

    unpaid_invoices = db.scalars(
        select(Invoice).where(Invoice.shop_id == shop_id, Invoice.status != "paid")
    ).all()
    pending_payments_paise = sum(max(0, inv.total_paise - inv.paid_paise) for inv in unpaid_invoices)

    return {
        "total_revenue_paise": total_revenue_paise,
        "total_revenue": total_revenue_paise / 100,
        "today_revenue_paise": today_revenue_paise,
        "today_revenue": today_revenue_paise / 100,
        "this_week_revenue": this_week_paise / 100,
        "prev_week_revenue": prev_week_paise / 100,
        "total_orders": len(all_orders),
        "pending_orders": len(pending_orders),
        "confirmed_orders": len(confirmed_orders),
        "completed_orders": len(completed_orders),
        "total_customers": total_customers,
        "pending_payments_paise": pending_payments_paise,
        "pending_payments": pending_payments_paise / 100,
        "outstanding_udhaar_paise": outstanding_udhaar_paise,
        "outstanding_udhaar": outstanding_udhaar_paise / 100,
        "payments_collected_paise": payments_collected_paise,
        "payments_collected": payments_collected_paise / 100,
        "low_stock_count": len(low_stock),
        "out_of_stock_count": len(out_of_stock),
        "inventory_value_paise": inventory_value_paise,
        "inventory_value": inventory_value_paise / 100,
        "supplier_spend_paise": supplier_spend_paise,
        "supplier_spend": supplier_spend_paise / 100,
        "known_profit_paise": known_profit_paise if has_cost_data else None,
        "known_profit": (known_profit_paise / 100) if has_cost_data else None,
        "daily_sales": [{"label": k, "revenue": v / 100} for k, v in daily_map.items()],
        "product_performance": product_performance,
        "low_stock_products": [
            {"id": p.id, "name": p.name, "stock": p.stock, "unit": p.unit, "threshold": p.low_stock_threshold}
            for p in low_stock
        ],
    }


@router.get("/api/dashboard/owner")
def owner_dashboard(ctx: AuthContext = Depends(require_owner), db: Session = Depends(get_db)):
    summary = _compute_shop_metrics(db, ctx.shop.id, days=30)
    recent_orders = db.scalars(
        select(Order).where(Order.shop_id == ctx.shop.id).order_by(Order.id.desc()).limit(6)
    ).all()
    cust_map = {
        c.id: c.name
        for c in db.scalars(select(CustomerProfile).where(CustomerProfile.shop_id == ctx.shop.id)).all()
    }
    recent_txs = db.scalars(
        select(CreditTransaction).where(CreditTransaction.shop_id == ctx.shop.id).order_by(CreditTransaction.id.desc()).limit(5)
    ).all()

    return {
        "shop": {
            "id": ctx.shop.id,
            "name": ctx.shop.name,
            "shop_code": ctx.shop.shop_code,
            "category": ctx.shop.category,
        },
        "metrics": summary,
        "recent_orders": [
            {
                "id": o.id,
                "order_number": o.order_number,
                "customer_name": cust_map.get(o.customer_id, "Walk-in"),
                "status": o.status,
                "total": o.total_paise / 100,
                "created_at": o.created_at.isoformat() if o.created_at else None,
            }
            for o in recent_orders
        ],
        "recent_transactions": [
            {
                "id": t.id,
                "customer_name": cust_map.get(t.customer_id, "Customer"),
                "tx_type": t.tx_type,
                "amount": t.amount_paise / 100,
                "description": t.description,
                "created_at": t.created_at.isoformat() if t.created_at else None,
            }
            for t in recent_txs
        ],
    }


@router.get("/api/dashboard/customer")
def customer_dashboard(ctx: AuthContext = Depends(require_customer), db: Session = Depends(get_db)):
    assert ctx.customer_profile is not None
    orders = db.scalars(
        select(Order)
        .where(Order.shop_id == ctx.shop.id, Order.customer_id == ctx.customer_profile.id)
        .order_by(Order.id.desc())
        .limit(10)
    ).all()
    quotes = db.scalars(
        select(Quotation)
        .where(Quotation.shop_id == ctx.shop.id, Quotation.customer_id == ctx.customer_profile.id)
        .order_by(Quotation.id.desc())
        .limit(10)
    ).all()
    txs = db.scalars(
        select(CreditTransaction)
        .where(CreditTransaction.shop_id == ctx.shop.id, CreditTransaction.customer_id == ctx.customer_profile.id)
        .order_by(CreditTransaction.id.desc())
        .limit(10)
    ).all()
    bal_paise = compute_customer_balance_paise(db, ctx.shop.id, ctx.customer_profile.id)
    pending_requests = sum(1 for o in orders if o.status in ("request_submitted", "awaiting_owner_confirmation"))
    pending_quotes = sum(1 for q in quotes if q.status == "sent")

    return {
        "shop": {
            "id": ctx.shop.id,
            "name": ctx.shop.name,
            "address": ctx.shop.address,
            "phone": ctx.shop.phone,
            "category": ctx.shop.category,
        },
        "customer": {
            "id": ctx.customer_profile.id,
            "name": ctx.customer_profile.name,
        },
        "metrics": {
            "total_orders": len(orders),
            "pending_requests": pending_requests,
            "pending_quotations": pending_quotes,
            "udhaar_balance_paise": bal_paise,
            "udhaar_balance": bal_paise / 100,
        },
        "recent_orders": [
            {
                "id": o.id,
                "order_number": o.order_number,
                "status": o.status,
                "total": o.total_paise / 100,
                "created_at": o.created_at.isoformat() if o.created_at else None,
            }
            for o in orders[:5]
        ],
        "recent_transactions": [
            {
                "id": t.id,
                "tx_type": t.tx_type,
                "amount": t.amount_paise / 100,
                "description": t.description,
                "created_at": t.created_at.isoformat() if t.created_at else None,
            }
            for t in txs[:5]
        ],
    }


@router.get("/api/reports/summary")
def reports_summary(
    days: int = Query(default=30, ge=1, le=365),
    product_id: Optional[int] = Query(default=None),
    customer_id: Optional[int] = Query(default=None),
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    return _compute_shop_metrics(db, ctx.shop.id, days=days, product_id=product_id, customer_id=customer_id)


@router.get("/api/reports/export/csv")
def export_reports_csv(
    days: int = Query(default=30, ge=1, le=365),
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    since = datetime.now(timezone.utc) - timedelta(days=days)
    orders = db.scalars(
        select(Order).where(Order.shop_id == ctx.shop.id, Order.created_at >= since).order_by(Order.id.desc())
    ).all()
    cust_map = {
        c.id: c.name
        for c in db.scalars(select(CustomerProfile).where(CustomerProfile.shop_id == ctx.shop.id)).all()
    }
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Order Number", "Customer", "Status", "Subtotal (INR)", "Tax (INR)", "Discount (INR)", "Total (INR)", "Date"])
    for o in orders:
        writer.writerow([
            o.order_number,
            cust_map.get(o.customer_id, "Walk-in"),
            o.status,
            f"{o.subtotal_paise / 100:.2f}",
            f"{o.tax_paise / 100:.2f}",
            f"{o.discount_paise / 100:.2f}",
            f"{o.total_paise / 100:.2f}",
            o.created_at.strftime("%Y-%m-%d %H:%M") if o.created_at else "",
        ])
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="dukaan-saathi-report.csv"'},
    )


@router.get("/api/reports/export/pdf")
def export_reports_pdf(
    days: int = Query(default=30, ge=1, le=365),
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    summary = _compute_shop_metrics(db, ctx.shop.id, days=days)
    pdf_bytes = build_report_pdf(ctx.shop.name, summary)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="dukaan-saathi-report.pdf"'},
    )
