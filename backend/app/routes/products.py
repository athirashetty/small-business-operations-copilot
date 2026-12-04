"""Product & inventory management routes (owner CRUD + customer shop catalog)."""
from __future__ import annotations

import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db.orm_models import InventoryTransaction, Product
from ..db.session import get_db
from ..models.product import ProductCreate, ProductUpdate, StockAdjustmentInput
from ..services.auth import AuthContext, require_customer, require_owner
from ..services.inventory import adjust_stock, serialize_product

router = APIRouter(tags=["products"])

STARTER_PRODUCTS = [
    ("Rice", "Grains", "kg", 65.0, 54.0, 40.0, 8.0, ["chawal", "akki", "sona masuri"]),
    ("Wheat Flour", "Grains", "kg", 42.0, 35.0, 30.0, 8.0, ["atta", "gehun atta"]),
    ("Toor Dal", "Pulses", "kg", 125.0, 108.0, 15.0, 5.0, ["dal", "bele", "arhar dal"]),
    ("Sunflower Oil", "Essentials", "litre", 155.0, 136.0, 12.0, 4.0, ["cooking oil", "oil", "tel"]),
    ("Sugar", "Essentials", "kg", 48.0, 40.0, 20.0, 5.0, ["chini", "sakre"]),
    ("Tea", "Beverages", "pack", 95.0, 78.0, 18.0, 5.0, ["chai patti", "tea powder"]),
    ("Milk", "Dairy", "litre", 30.0, 26.0, 10.0, 4.0, ["doodh", "haalu"]),
    ("Salt", "Essentials", "pack", 20.0, 14.0, 25.0, 6.0, ["namak", "uppu"]),
]


@router.get("/api/products")
def owner_list_products(
    search: str = Query(default=""),
    category: str = Query(default=""),
    stock_filter: str = Query(default="all"),  # all | low | out
    sort: str = Query(default="name"),  # name | stock_asc | price_desc
    include_inactive: bool = Query(default=False),
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    stmt = select(Product).where(Product.shop_id == ctx.shop.id)
    if not include_inactive:
        stmt = stmt.where(Product.active.is_(True))
    if category and category.lower() != "all":
        stmt = stmt.where(Product.category == category)
    rows = list(db.scalars(stmt).all())

    if search.strip():
        q = search.strip().lower()
        rows = [
            p for p in rows
            if q in p.name.lower() or q in p.category.lower() or q in (p.aliases_json or "").lower()
        ]
    if stock_filter == "low":
        rows = [p for p in rows if p.stock <= p.low_stock_threshold]
    elif stock_filter == "out":
        rows = [p for p in rows if p.stock <= 0]

    if sort == "stock_asc":
        rows.sort(key=lambda p: p.stock)
    elif sort == "price_desc":
        rows.sort(key=lambda p: p.selling_price_paise, reverse=True)
    else:
        rows.sort(key=lambda p: p.name.lower())

    return {
        "products": [serialize_product(p) for p in rows],
        "currency": "INR",
    }


@router.post("/api/products", status_code=status.HTTP_201_CREATED)
def create_product(
    payload: ProductCreate,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    existing = db.scalar(
        select(Product).where(
            Product.shop_id == ctx.shop.id,
            Product.name.ilike(payload.name.strip()),
        )
    )
    if existing and existing.active:
        raise HTTPException(status_code=409, detail="A product with this name already exists in your shop.")

    selling_paise = round(payload.selling_price * 100)
    cost_paise = round(payload.cost_price * 100) if payload.cost_price is not None else None

    if existing and not existing.active:
        existing.active = True
        existing.sku = payload.sku
        existing.category = payload.category.strip()
        existing.unit = payload.unit.strip()
        existing.selling_price_paise = selling_paise
        existing.cost_price_paise = cost_paise
        existing.low_stock_threshold = payload.low_stock_threshold
        existing.image_url = payload.image_url
        existing.aliases_json = json.dumps(payload.aliases)
        existing.stock = 0.0
        product = existing
    else:
        product = Product(
            shop_id=ctx.shop.id,
            name=payload.name.strip(),
            sku=payload.sku,
            category=payload.category.strip(),
            unit=payload.unit.strip(),
            selling_price_paise=selling_paise,
            cost_price_paise=cost_paise,
            stock=0.0,
            low_stock_threshold=payload.low_stock_threshold,
            image_url=payload.image_url,
            aliases_json=json.dumps(payload.aliases),
            active=True,
        )
        db.add(product)
    db.flush()

    if payload.stock > 0:
        adjust_stock(
            db,
            shop_id=ctx.shop.id,
            product=product,
            delta=payload.stock,
            reason="initial_stock",
            actor_user_id=ctx.user.id,
            reference_type="product",
            reference_id=product.id,
        )

    db.commit()
    db.refresh(product)
    return serialize_product(product)


@router.post("/api/products/seed-starter")
def seed_starter_catalog(
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    added = 0
    for name, category, unit, price, cost, stock, threshold, aliases in STARTER_PRODUCTS:
        exists = db.scalar(
            select(Product).where(Product.shop_id == ctx.shop.id, Product.name.ilike(name))
        )
        if exists:
            continue
        p = Product(
            shop_id=ctx.shop.id,
            name=name,
            category=category,
            unit=unit,
            selling_price_paise=round(price * 100),
            cost_price_paise=round(cost * 100),
            stock=0.0,
            low_stock_threshold=threshold,
            aliases_json=json.dumps(aliases),
            active=True,
        )
        db.add(p)
        db.flush()
        adjust_stock(
            db,
            shop_id=ctx.shop.id,
            product=p,
            delta=stock,
            reason="starter_catalog",
            actor_user_id=ctx.user.id,
            reference_type="product",
            reference_id=p.id,
        )
        added += 1
    db.commit()
    return {"added": added, "message": f"Added {added} starter products."}


@router.get("/api/products/{product_id}")
def get_product(
    product_id: int,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    product = db.scalar(
        select(Product).where(Product.id == product_id, Product.shop_id == ctx.shop.id)
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found.")
    return serialize_product(product)


@router.patch("/api/products/{product_id}")
def update_product(
    product_id: int,
    payload: ProductUpdate,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    product = db.scalar(
        select(Product).where(Product.id == product_id, Product.shop_id == ctx.shop.id)
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found.")

    if payload.name is not None:
        product.name = payload.name.strip()
    if payload.sku is not None:
        product.sku = payload.sku
    if payload.category is not None:
        product.category = payload.category.strip()
    if payload.unit is not None:
        product.unit = payload.unit.strip()
    if payload.selling_price is not None:
        product.selling_price_paise = round(payload.selling_price * 100)
    if payload.cost_price is not None:
        product.cost_price_paise = round(payload.cost_price * 100)
    if payload.low_stock_threshold is not None:
        product.low_stock_threshold = payload.low_stock_threshold
    if payload.image_url is not None:
        product.image_url = payload.image_url
    if payload.aliases is not None:
        product.aliases_json = json.dumps(payload.aliases)
    if payload.active is not None:
        product.active = payload.active

    db.commit()
    db.refresh(product)
    return serialize_product(product)


@router.delete("/api/products/{product_id}")
def delete_product(
    product_id: int,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    product = db.scalar(
        select(Product).where(Product.id == product_id, Product.shop_id == ctx.shop.id)
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found.")
    product.active = False
    db.commit()
    return {"message": f"{product.name} removed from active catalog."}


@router.post("/api/products/{product_id}/adjust-stock")
def adjust_product_stock(
    product_id: int,
    payload: StockAdjustmentInput,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    product = db.scalar(
        select(Product).where(Product.id == product_id, Product.shop_id == ctx.shop.id)
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found.")

    tx = adjust_stock(
        db,
        shop_id=ctx.shop.id,
        product=product,
        delta=payload.delta,
        reason=payload.reason,
        actor_user_id=ctx.user.id,
        notes=payload.notes,
        allow_negative=ctx.shop.negative_stock_allowed,
    )
    db.commit()
    db.refresh(product)
    db.refresh(tx)
    return {
        "product": serialize_product(product),
        "transaction": {
            "id": tx.id,
            "change_qty": tx.change_qty,
            "balance_after": tx.balance_after,
            "reason": tx.reason,
            "notes": tx.notes,
            "created_at": tx.created_at.isoformat() if tx.created_at else None,
        },
    }


@router.get("/api/products/{product_id}/transactions")
def product_transactions(
    product_id: int,
    ctx: AuthContext = Depends(require_owner),
    db: Session = Depends(get_db),
):
    product = db.scalar(
        select(Product).where(Product.id == product_id, Product.shop_id == ctx.shop.id)
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found.")

    rows = db.scalars(
        select(InventoryTransaction)
        .where(InventoryTransaction.product_id == product.id, InventoryTransaction.shop_id == ctx.shop.id)
        .order_by(InventoryTransaction.id.desc())
        .limit(100)
    ).all()
    return {
        "transactions": [
            {
                "id": t.id,
                "change_qty": t.change_qty,
                "balance_after": t.balance_after,
                "reason": t.reason,
                "reference_type": t.reference_type,
                "reference_id": t.reference_id,
                "notes": t.notes,
                "created_at": t.created_at.isoformat() if t.created_at else None,
            }
            for t in rows
        ]
    }


@router.get("/api/customer/products")
def customer_list_products(
    search: str = Query(default=""),
    category: str = Query(default=""),
    ctx: AuthContext = Depends(require_customer),
    db: Session = Depends(get_db),
):
    stmt = select(Product).where(Product.shop_id == ctx.shop.id, Product.active.is_(True))
    if category and category.lower() != "all":
        stmt = stmt.where(Product.category == category)
    rows = list(db.scalars(stmt.order_by(Product.name.asc())).all())
    if search.strip():
        q = search.strip().lower()
        rows = [p for p in rows if q in p.name.lower() or q in p.category.lower()]

    return {
        "products": [
            {
                "id": p.id,
                "name": p.name,
                "category": p.category,
                "unit": p.unit,
                "unit_price": p.selling_price_paise / 100,
                "selling_price_paise": p.selling_price_paise,
                "stock": p.stock,
                "in_stock": p.stock > 0,
                "is_low_stock": p.stock <= p.low_stock_threshold,
                "image_url": p.image_url,
            }
            for p in rows
        ],
        "currency": "INR",
    }
