"""Supplier directory, supplier-product links, and purchase order lifecycle."""
from __future__ import annotations

import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..db.orm_models import Product, PurchaseOrder, PurchaseOrderItem, Supplier, SupplierProduct
from ..db.session import get_db
from ..models.business import (
    PurchaseOrderCreate,
    PurchaseOrderReceiveInput,
    PurchaseOrderStatusInput,
    SupplierCreate,
    SupplierProductLinkInput,
    SupplierUpdate,
)
from ..services.auth import AuthContext, require_owner
from ..services.inventory import adjust_stock

router = APIRouter(tags=["suppliers"])


def _serialize_po(po: PurchaseOrder, supplier_name: str) -> dict:
    return {
        "id": po.id,
        "po_number": po.po_number,
        "shop_id": po.shop_id,
        "supplier_id": po.supplier_id,
        "supplier_name": supplier_name,
        "status": po.status,
        "total_paise": po.total_paise,
        "total": po.total_paise / 100,
        "notes": po.notes,
        "created_at": po.created_at.isoformat() if po.created_at else None,
        "updated_at": po.updated_at.isoformat() if po.updated_at else None,
        "items": [
            {
                "id": it.id,
                "product_id": it.product_id,
                "product_name": it.product_name,
                "quantity_ordered": it.quantity_ordered,
                "quantity_received": it.quantity_received,
                "unit": it.unit,
                "unit_price_paise": it.unit_price_paise,
                "unit_price": it.unit_price_paise / 100,
                "line_total_paise": it.line_total_paise,
                "line_total": it.line_total_paise / 100,
            }
            for it in po.items
        ],
    }


@router.get("/api/suppliers")
def list_suppliers(ctx: AuthContext = Depends(require_owner), db: Session = Depends(get_db)):
    suppliers = db.scalars(
        select(Supplier).where(Supplier.shop_id == ctx.shop.id, Supplier.active.is_(True)).order_by(Supplier.name.asc())
    ).all()
    links = db.scalars(
        select(SupplierProduct)
        .join(Supplier, Supplier.id == SupplierProduct.supplier_id)
        .where(Supplier.shop_id == ctx.shop.id)
    ).all()
    prod_map = {
        p.id: p.name
        for p in db.scalars(select(Product).where(Product.shop_id == ctx.shop.id)).all()
    }
    links_by_sup: dict[int, list[dict]] = {}
    for lk in links:
        links_by_sup.setdefault(lk.supplier_id, []).append({
            "id": lk.id,
            "product_id": lk.product_id,
            "product_name": prod_map.get(lk.product_id, "Unknown"),
            "purchase_price_paise": lk.purchase_price_paise,
            "purchase_price": lk.purchase_price_paise / 100,
            "lead_time_days": lk.lead_time_days,
        })

    return {
        "suppliers": [
            {
                "id": s.id,
                "name": s.name,
                "phone": s.phone,
                "email": s.email,
                "address": s.address,
                "notes": s.notes,
                "products": links_by_sup.get(s.id, []),
                "created_at": s.created_at.isoformat() if s.created_at else None,
            }
            for s in suppliers
        ]
    }


@router.post("/api/suppliers", status_code=status.HTTP_201_CREATED)
def create_supplier(payload: SupplierCreate, ctx: AuthContext = Depends(require_owner), db: Session = Depends(get_db)):
    sup = Supplier(
        shop_id=ctx.shop.id,
        name=payload.name.strip(),
        phone=payload.phone.strip() if payload.phone else None,
        email=payload.email.strip().lower() if payload.email else None,
        address=payload.address.strip() if payload.address else None,
        notes=payload.notes.strip() if payload.notes else None,
    )
    db.add(sup)
    db.commit()
    db.refresh(sup)
    return {
        "id": sup.id,
        "name": sup.name,
        "phone": sup.phone,
        "email": sup.email,
        "address": sup.address,
        "notes": sup.notes,
        "products": [],
    }


@router.patch("/api/suppliers/{supplier_id}")
def update_supplier(
    supplier_id: int,
    payload: SupplierUpdate,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    sup = db.scalar(select(Supplier).where(Supplier.id == supplier_id, Supplier.shop_id == ctx.shop.id))
    if sup is None:
        raise HTTPException(status_code=404, detail="Supplier not found.")
    if payload.name is not None:
        sup.name = payload.name.strip()
    if payload.phone is not None:
        sup.phone = payload.phone.strip() or None
    if payload.email is not None:
        sup.email = payload.email.strip().lower() or None
    if payload.address is not None:
        sup.address = payload.address.strip() or None
    if payload.notes is not None:
        sup.notes = payload.notes.strip() or None
    if payload.active is not None:
        sup.active = payload.active
    db.commit()
    return {"id": sup.id, "name": sup.name, "phone": sup.phone, "email": sup.email, "address": sup.address, "active": sup.active}


@router.delete("/api/suppliers/{supplier_id}")
def delete_supplier(supplier_id: int, ctx: AuthContext = Depends(require_owner), db: Session = Depends(get_db)):
    sup = db.scalar(select(Supplier).where(Supplier.id == supplier_id, Supplier.shop_id == ctx.shop.id))
    if sup is None:
        raise HTTPException(status_code=404, detail="Supplier not found.")
    sup.active = False
    db.commit()
    return {"message": f"Supplier '{sup.name}' deactivated."}


@router.post("/api/suppliers/{supplier_id}/products")
def link_supplier_product(
    supplier_id: int,
    payload: SupplierProductLinkInput,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    sup = db.scalar(select(Supplier).where(Supplier.id == supplier_id, Supplier.shop_id == ctx.shop.id))
    if sup is None:
        raise HTTPException(status_code=404, detail="Supplier not found.")
    prod = db.scalar(select(Product).where(Product.id == payload.product_id, Product.shop_id == ctx.shop.id))
    if prod is None:
        raise HTTPException(status_code=404, detail="Product not found.")

    link = db.scalar(
        select(SupplierProduct).where(
            SupplierProduct.supplier_id == sup.id,
            SupplierProduct.product_id == prod.id,
        )
    )
    price_paise = round(payload.purchase_price * 100)
    if link:
        link.purchase_price_paise = price_paise
        link.lead_time_days = payload.lead_time_days
    else:
        link = SupplierProduct(
            supplier_id=sup.id,
            product_id=prod.id,
            purchase_price_paise=price_paise,
            lead_time_days=payload.lead_time_days,
        )
        db.add(link)
    db.commit()
    return {"supplier_id": sup.id, "product_id": prod.id, "purchase_price": price_paise / 100, "lead_time_days": payload.lead_time_days}


@router.get("/api/purchase-orders")
def list_purchase_orders(ctx: AuthContext = Depends(require_owner), db: Session = Depends(get_db)):
    pos = db.scalars(
        select(PurchaseOrder)
        .options(selectinload(PurchaseOrder.items))
        .where(PurchaseOrder.shop_id == ctx.shop.id)
        .order_by(PurchaseOrder.id.desc())
    ).all()
    sup_map = {
        s.id: s.name
        for s in db.scalars(select(Supplier).where(Supplier.shop_id == ctx.shop.id)).all()
    }
    return {"purchase_orders": [_serialize_po(po, sup_map.get(po.supplier_id, "Supplier")) for po in pos]}


@router.post("/api/purchase-orders", status_code=status.HTTP_201_CREATED)
def create_purchase_order(
    payload: PurchaseOrderCreate,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    sup = db.scalar(select(Supplier).where(Supplier.id == payload.supplier_id, Supplier.shop_id == ctx.shop.id))
    if sup is None:
        raise HTTPException(status_code=404, detail="Supplier not found.")

    total_paise = 0
    lines = []
    for it in payload.items:
        unit_paise = round(it.unit_price * 100)
        line_paise = round(unit_paise * it.quantity_ordered)
        total_paise += line_paise
        lines.append({
            "product_id": it.product_id,
            "product_name": it.product_name.strip(),
            "quantity_ordered": it.quantity_ordered,
            "quantity_received": 0.0,
            "unit": it.unit.strip(),
            "unit_price_paise": unit_paise,
            "line_total_paise": line_paise,
        })

    po = PurchaseOrder(
        shop_id=ctx.shop.id,
        supplier_id=sup.id,
        po_number=f"PO-{secrets.token_hex(3).upper()}",
        status="pending_approval",
        total_paise=total_paise,
        notes=payload.notes,
    )
    db.add(po)
    db.flush()
    for ln in lines:
        db.add(PurchaseOrderItem(purchase_order_id=po.id, **ln))
    db.commit()
    po = db.scalar(select(PurchaseOrder).options(selectinload(PurchaseOrder.items)).where(PurchaseOrder.id == po.id))
    return _serialize_po(po, sup.name)


@router.patch("/api/purchase-orders/{po_id}/status")
def update_po_status(
    po_id: int,
    payload: PurchaseOrderStatusInput,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    po = db.scalar(
        select(PurchaseOrder)
        .options(selectinload(PurchaseOrder.items))
        .where(PurchaseOrder.id == po_id, PurchaseOrder.shop_id == ctx.shop.id)
    )
    if po is None:
        raise HTTPException(status_code=404, detail="Purchase order not found.")
    if po.status in ("received", "cancelled"):
        raise HTTPException(status_code=409, detail=f"Purchase order is already '{po.status}'.")
    po.status = payload.status
    db.commit()
    sup = db.get(Supplier, po.supplier_id)
    return _serialize_po(po, sup.name if sup else "Supplier")


@router.post("/api/purchase-orders/{po_id}/receive")
def receive_purchase_order(
    po_id: int,
    payload: PurchaseOrderReceiveInput,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    po = db.scalar(
        select(PurchaseOrder)
        .options(selectinload(PurchaseOrder.items))
        .where(PurchaseOrder.id == po_id, PurchaseOrder.shop_id == ctx.shop.id)
    )
    if po is None:
        raise HTTPException(status_code=404, detail="Purchase order not found.")
    if po.status in ("cancelled", "received"):
        raise HTTPException(status_code=409, detail=f"Cannot receive stock for '{po.status}' purchase order.")

    item_map = {it.id: it for it in po.items}
    for recv in payload.items:
        item = item_map.get(recv.item_id)
        if item is None:
            raise HTTPException(status_code=404, detail=f"Purchase order item {recv.item_id} not found.")
        remaining = max(0.0, item.quantity_ordered - item.quantity_received)
        if recv.quantity_received > remaining + 1e-6:
            raise HTTPException(status_code=400, detail=f"Cannot receive more than remaining quantity ({remaining:g}) for {item.product_name}.")
        item.quantity_received = round(item.quantity_received + recv.quantity_received, 4)

        if item.product_id is not None:
            product = db.get(Product, item.product_id)
            if product:
                adjust_stock(
                    db,
                    shop_id=ctx.shop.id,
                    product=product,
                    delta=recv.quantity_received,
                    reason="purchase_order_received",
                    actor_user_id=ctx.user.id,
                    reference_type="purchase_order",
                    reference_id=po.id,
                    notes=po.po_number,
                )

    all_done = all(it.quantity_received >= it.quantity_ordered - 1e-6 for it in po.items)
    po.status = "received" if all_done else "partially_received"
    db.commit()
    sup = db.get(Supplier, po.supplier_id)
    return _serialize_po(po, sup.name if sup else "Supplier")
