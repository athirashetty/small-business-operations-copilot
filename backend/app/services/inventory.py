"""Inventory queries, product matching, and transactional stock adjustments."""
from __future__ import annotations

import json
from difflib import SequenceMatcher
from typing import Optional

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db.orm_models import InventoryTransaction, Product


def serialize_product(p: Product) -> dict:
    try:
        aliases = json.loads(p.aliases_json or "[]")
    except (TypeError, json.JSONDecodeError):
        aliases = []
    return {
        "id": p.id,
        "shop_id": p.shop_id,
        "name": p.name,
        "sku": p.sku,
        "category": p.category,
        "unit": p.unit,
        "selling_price_paise": p.selling_price_paise,
        "unit_price": p.selling_price_paise / 100,
        "cost_price_paise": p.cost_price_paise,
        "cost_price": (p.cost_price_paise / 100) if p.cost_price_paise is not None else None,
        "stock": p.stock,
        "low_stock_threshold": p.low_stock_threshold,
        "is_low_stock": p.stock <= p.low_stock_threshold,
        "is_out_of_stock": p.stock <= 0,
        "image_url": p.image_url,
        "aliases": aliases,
        "active": p.active,
        "created_at": p.created_at.isoformat() if p.created_at else None,
        "updated_at": p.updated_at.isoformat() if p.updated_at else None,
    }


def list_products(db: Session, shop_id: int, include_inactive: bool = False) -> list[dict]:
    stmt = select(Product).where(Product.shop_id == shop_id)
    if not include_inactive:
        stmt = stmt.where(Product.active.is_(True))
    stmt = stmt.order_by(Product.name.asc())
    return [serialize_product(p) for p in db.scalars(stmt).all()]


def find_product_candidates(db: Session, shop_id: int, name: str) -> list[Product]:
    """Return exact or close candidate products for a shop without guessing when ambiguous."""
    key = " ".join((name or "").casefold().strip().split())
    if not key:
        return []
    products = list(
        db.scalars(
            select(Product).where(Product.shop_id == shop_id, Product.active.is_(True))
        ).all()
    )

    exact = [p for p in products if p.name.casefold() == key]
    if exact:
        return exact

    # Check explicit aliases
    alias_hits = []
    for p in products:
        try:
            aliases = [a.casefold().strip() for a in json.loads(p.aliases_json or "[]")]
        except (TypeError, json.JSONDecodeError):
            aliases = []
        if key in aliases:
            alias_hits.append(p)
    if alias_hits:
        return alias_hits

    # Substring containment (e.g., "sona masuri rice" matching "Sona Masuri Rice" or "Rice")
    contains_hits = [
        p for p in products if key in p.name.casefold() or p.name.casefold() in key
    ]
    if contains_hits:
        return contains_hits

    # High-similarity fuzzy match (spelling errors)
    close = [
        p
        for p in products
        if SequenceMatcher(None, key, p.name.casefold()).ratio() >= 0.78
    ]
    return close


def find_product(db: Session, shop_id: int, name: str) -> Optional[Product]:
    candidates = find_product_candidates(db, shop_id, name)
    return candidates[0] if len(candidates) == 1 else None


def adjust_stock(
    db: Session,
    *,
    shop_id: int,
    product: Product,
    delta: float,
    reason: str,
    actor_user_id: Optional[int] = None,
    reference_type: Optional[str] = None,
    reference_id: Optional[int] = None,
    notes: Optional[str] = None,
    allow_negative: bool = False,
) -> InventoryTransaction:
    new_stock = round(product.stock + delta, 4)
    if new_stock < 0 and not allow_negative:
        raise HTTPException(
            status_code=409,
            detail=f"Insufficient stock for {product.name}: available {product.stock:g} {product.unit}.",
        )
    product.stock = new_stock
    tx = InventoryTransaction(
        shop_id=shop_id,
        product_id=product.id,
        change_qty=delta,
        balance_after=new_stock,
        reason=reason,
        reference_type=reference_type,
        reference_id=reference_id,
        notes=notes,
        created_by=actor_user_id,
    )
    db.add(tx)
    return tx
