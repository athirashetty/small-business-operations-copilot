"""Unit normalization helpers so 'litres' matches 'litre', 'kilo' matches 'kg', etc."""
from __future__ import annotations

UNIT_ALIASES: dict[str, str] = {
    "kg": "kg",
    "kgs": "kg",
    "kilo": "kg",
    "kilos": "kg",
    "kilogram": "kg",
    "kilograms": "kg",
    "किलो": "kg",
    "ಕೆಜಿ": "kg",
    "g": "g",
    "gm": "g",
    "gms": "g",
    "gram": "g",
    "grams": "g",
    "l": "litre",
    "ltr": "litre",
    "liter": "litre",
    "liters": "litre",
    "litre": "litre",
    "litres": "litre",
    "लीटर": "litre",
    "ml": "ml",
    "pack": "pack",
    "packs": "pack",
    "packet": "pack",
    "packets": "pack",
    "pkt": "pack",
    "pkts": "pack",
    "पैकेट": "pack",
    "piece": "piece",
    "pieces": "piece",
    "pc": "piece",
    "pcs": "piece",
    "unit": "piece",
    "units": "piece",
    "bottle": "bottle",
    "bottles": "bottle",
    "box": "box",
    "boxes": "box",
    "dozen": "dozen",
    "doz": "dozen",
}


def normalize_unit(unit: str) -> str:
    cleaned = " ".join((unit or "").strip().lower().split())
    return UNIT_ALIASES.get(cleaned, cleaned)


def units_compatible(requested_unit: str, product_unit: str) -> tuple[bool, float]:
    """Return (compatible, multiplier_from_requested_to_product)."""
    req = normalize_unit(requested_unit)
    prod = normalize_unit(product_unit)
    if req == prod:
        return True, 1.0
    if req == "g" and prod == "kg":
        return True, 0.001
    if req == "kg" and prod == "g":
        return True, 1000.0
    if req == "ml" and prod == "litre":
        return True, 0.001
    if req == "litre" and prod == "ml":
        return True, 1000.0
    return False, 1.0
