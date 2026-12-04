"""Quotation line builder using shop inventory, unit normalization, and integer paise math."""
from __future__ import annotations

from sqlalchemy.orm import Session

from .inventory import find_product_candidates
from .units import units_compatible


def build(db: Session, shop_id: int, items: list[dict]) -> tuple[list[dict], list[str], int]:
    lines: list[dict] = []
    warnings: list[str] = []
    total_paise = 0

    for item in items:
        requested_name = item["product_name"]
        qty = float(item["quantity"])
        unit = item["unit"]
        confidence = float(item.get("confidence", 1.0))

        candidates = find_product_candidates(db, shop_id, requested_name)
        if not candidates:
            warnings.append(f"No inventory match for '{requested_name}'. Please review or add it to catalog.")
            lines.append({
                "requested_product": requested_name,
                "product_id": None,
                "product_name": None,
                "quantity": qty,
                "unit": unit,
                "unit_price_paise": None,
                "cost_price_paise": None,
                "line_total_paise": None,
                "stock_status": "unmatched",
                "confidence": confidence,
            })
            continue

        if len(candidates) > 1:
            names = ", ".join(c.name for c in candidates[:4])
            warnings.append(f"Multiple products match '{requested_name}' ({names}). Clarification needed.")
            lines.append({
                "requested_product": requested_name,
                "product_id": None,
                "product_name": None,
                "quantity": qty,
                "unit": unit,
                "unit_price_paise": None,
                "cost_price_paise": None,
                "line_total_paise": None,
                "stock_status": "ambiguous",
                "confidence": min(confidence, 0.5),
            })
            continue

        product = candidates[0]
        compatible, multiplier = units_compatible(unit, product.unit)
        if not compatible:
            warnings.append(
                f"Unit mismatch for {product.name}: requested '{unit}', sold by '{product.unit}'."
            )
            lines.append({
                "requested_product": requested_name,
                "product_id": product.id,
                "product_name": product.name,
                "quantity": qty,
                "unit": unit,
                "unit_price_paise": None,
                "cost_price_paise": product.cost_price_paise,
                "line_total_paise": None,
                "stock_status": "unit_mismatch",
                "confidence": confidence,
            })
            continue

        normalized_qty = round(qty * multiplier, 4)
        line_total = round(product.selling_price_paise * normalized_qty)
        available = normalized_qty <= product.stock
        stock_status = "available" if available else "insufficient"
        if not available:
            warnings.append(
                f"Insufficient stock for {product.name}: requested {normalized_qty:g} {product.unit}, available {product.stock:g}."
            )
        total_paise += line_total
        lines.append({
            "requested_product": requested_name,
            "product_id": product.id,
            "product_name": product.name,
            "quantity": normalized_qty,
            "unit": product.unit,
            "unit_price_paise": product.selling_price_paise,
            "cost_price_paise": product.cost_price_paise,
            "line_total_paise": line_total,
            "stock_status": stock_status,
            "confidence": confidence,
        })

    return lines, warnings, total_paise
