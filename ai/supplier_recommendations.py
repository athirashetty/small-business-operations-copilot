"""Smart supplier reorder recommendations linking low-stock products to configured suppliers."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.db.orm_models import Product, Supplier, SupplierProduct

from .inventory_assistant import analyze_inventory


def recommend_supplier_orders(db: Session, shop_id: int) -> dict:
    inv = analyze_inventory(db, shop_id)
    links = db.scalars(
        select(SupplierProduct)
        .join(Supplier, Supplier.id == SupplierProduct.supplier_id)
        .where(Supplier.shop_id == shop_id, Supplier.active.is_(True))
    ).all()
    sup_map = {
        s.id: s
        for s in db.scalars(select(Supplier).where(Supplier.shop_id == shop_id, Supplier.active.is_(True))).all()
    }
    prod_map = {
        p.id: p
        for p in db.scalars(select(Product).where(Product.shop_id == shop_id, Product.active.is_(True))).all()
    }

    best_supplier_for_product: dict[int, tuple[Supplier, SupplierProduct]] = {}
    for lk in links:
        sup = sup_map.get(lk.supplier_id)
        if not sup:
            continue
        current = best_supplier_for_product.get(lk.product_id)
        if current is None or lk.purchase_price_paise < current[1].purchase_price_paise:
            best_supplier_for_product[lk.product_id] = (sup, lk)

    recommendations = []
    for item in inv["inventory_items"]:
        if not item["needs_restock"] or item["suggested_reorder_qty"] <= 0:
            continue
        pid = item["product_id"]
        prod = prod_map.get(pid)
        match = best_supplier_for_product.get(pid)
        sup_info = None
        est_cost = None
        if match:
            sup, lk = match
            sup_info = {
                "supplier_id": sup.id,
                "supplier_name": sup.name,
                "supplier_phone": sup.phone,
                "purchase_price": lk.purchase_price_paise / 100,
                "lead_time_days": lk.lead_time_days,
            }
            est_cost = round((lk.purchase_price_paise * item["suggested_reorder_qty"]) / 100, 2)
        elif prod and prod.cost_price_paise:
            est_cost = round((prod.cost_price_paise * item["suggested_reorder_qty"]) / 100, 2)

        recommendations.append({
            **item,
            "recommended_supplier": sup_info,
            "estimated_order_cost": est_cost,
        })

    return {"recommendations": recommendations}
