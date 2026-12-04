"""Intelligent inventory matching with aliases, typos, and ambiguity detection."""
from __future__ import annotations

from sqlalchemy.orm import Session

from backend.app.services.inventory import find_product_candidates, serialize_product
from backend.app.services.units import units_compatible


def match_requested_items(db: Session, shop_id: int, items: list[dict]) -> dict:
    matched = []
    clarifications = []

    for item in items:
        name = item["product_name"]
        qty = float(item["quantity"])
        unit = item["unit"]
        candidates = find_product_candidates(db, shop_id, name)

        if not candidates:
            clarifications.append(f"Product '{name}' was not found in shop inventory.")
            matched.append({
                "requested_name": name,
                "status": "unmatched",
                "quantity": qty,
                "unit": unit,
                "product": None,
                "candidates": [],
            })
        elif len(candidates) > 1:
            names = [c.name for c in candidates[:5]]
            clarifications.append(f"'{name}' matches multiple products ({', '.join(names)}). Which one did you mean?")
            matched.append({
                "requested_name": name,
                "status": "ambiguous",
                "quantity": qty,
                "unit": unit,
                "product": None,
                "candidates": [serialize_product(c) for c in candidates[:5]],
            })
        else:
            prod = candidates[0]
            ok_unit, _ = units_compatible(unit, prod.unit)
            if not ok_unit:
                clarifications.append(f"'{prod.name}' is sold by '{prod.unit}', not '{unit}'. Please confirm unit.")
            matched.append({
                "requested_name": name,
                "status": "matched" if ok_unit else "unit_mismatch",
                "quantity": qty,
                "unit": unit,
                "product": serialize_product(prod),
                "candidates": [],
            })

    return {
        "matched_items": matched,
        "clarification_questions": clarifications,
        "needs_clarification": len(clarifications) > 0,
    }
