"""Natural-language order request extraction using Gemini + deterministic multilingual fallback."""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Optional

from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.db.orm_models import AIInteraction, Product
from backend.app.services.units import normalize_unit

from .gemini_client import generate_json
from .multilingual import detect_regional_language, normalize_assistant_language
from .product_matcher import match_requested_items

PROMPT_PATH = Path(__file__).resolve().parent / "prompts" / "order_extraction.txt"

NUMBER_WORDS: dict[str, float] = {
    "half": 0.5, "aadha": 0.5, "ardha": 0.5, "ಒಂದು": 1.0, "ಎರಡು": 2.0, "ಮೂರು": 3.0,
    "ನಾಲ್ಕು": 4.0, "ಐದು": 5.0, "ಒಂದು ಅರ್ಧ": 1.5,
    "ek": 1.0, "one": 1.0, "do": 2.0, "two": 2.0, "teen": 3.0, "three": 3.0,
    "char": 4.0, "four": 4.0, "paanch": 5.0, "five": 5.0, "six": 6.0, "ten": 10.0,
    "dozen": 12.0, "एक": 1.0, "दो": 2.0, "तीन": 3.0, "चार": 4.0, "पांच": 5.0,
}

COMMON_UNITS = (
    "kg|kgs|kilo|kilos|kilogram|kilograms|g|gm|gms|gram|grams|"
    "l|ltr|liter|liters|litre|litres|ml|pack|packs|packet|packets|pkt|"
    "piece|pieces|pc|pcs|bottle|bottles|box|boxes|dozen|"
    "किलो|लीटर|पैकेट|ಕೆಜಿ|ಪ್ಯಾಕೆಟ್|ಲೀಟರ್"
)

_NUM_UNIT_NAME_RE = re.compile(
    rf"(?P<qty>\d+(?:\.\d+)?|{'|'.join(map(re.escape, sorted(NUMBER_WORDS, key=len, reverse=True)))})\s*"
    rf"(?P<unit>{COMMON_UNITS})\s+(?:of\s+)?(?P<name>[^,\n;]+)",
    re.IGNORECASE | re.UNICODE,
)


class _LLMItem(BaseModel):
    product_name: str = Field(min_length=1, max_length=120)
    quantity: float = Field(gt=0, le=100_000)
    unit: str = Field(min_length=1, max_length=32)
    confidence: float = Field(default=0.85, ge=0, le=1)


class _LLMExtraction(BaseModel):
    items: list[_LLMItem] = Field(default_factory=list)
    missing_details: list[str] = Field(default_factory=list)
    needs_clarification: bool = False
    clarification_questions: list[str] = Field(default_factory=list)


def _clean_item_phrase(raw_phrase: str) -> str:
    # Remove trailing conversational connectors across EN/HI/KN
    cleaned = re.split(r"\b(?:and|aur|or|with|bhej do|chahiye|please|plz|give me|beku|kodi|ಮತ್ತು|ಬೇಕಾಗಿದೆ|ಬೇಕು|ಕೊಡಿ)\b", raw_phrase, maxsplit=1, flags=re.IGNORECASE)[0]
    cleaned = re.sub(r"^(?:of|ka|ki|ke)\s+", "", cleaned.strip(), flags=re.IGNORECASE)
    return cleaned.strip(" .,-")


def _fallback_extract(message: str, catalog: list[Product]) -> dict[str, Any]:
    segments = re.split(r"[,;\n]|\b(?:and|aur|ಮತ್ತು|और)\b", message, flags=re.IGNORECASE)
    items: list[dict[str, Any]] = []
    missing_details: list[str] = []

    for seg in segments:
        seg = seg.strip()
        if not seg:
            continue
        match = _NUM_UNIT_NAME_RE.search(seg)
        if match:
            raw_qty = match.group("qty").lower()
            qty = NUMBER_WORDS.get(raw_qty)
            if qty is None:
                try:
                    qty = float(raw_qty)
                except ValueError:
                    qty = 1.0
            unit = normalize_unit(match.group("unit"))
            name = _clean_item_phrase(match.group("name"))
            if name:
                items.append({
                    "product_name": name,
                    "quantity": qty,
                    "unit": unit,
                    "confidence": 0.85,
                })
                continue

        # Fallback: check if a catalog product name/alias is mentioned with a bare number
        seg_lower = seg.lower()
        found_prod = None
        for p in catalog:
            names = [p.name.lower()] + [a.lower() for a in json.loads(p.aliases_json or "[]")]
            if any(n and n in seg_lower for n in names):
                found_prod = p
                break
        if found_prod:
            num_match = re.search(r"(\d+(?:\.\d+)?)", seg)
            if num_match:
                items.append({
                    "product_name": found_prod.name,
                    "quantity": float(num_match.group(1)),
                    "unit": found_prod.unit,
                    "confidence": 0.78,
                })
            else:
                missing_details.append(f"Quantity for '{found_prod.name}' was not specified.")

    if not items and not missing_details:
        missing_details.append("Could not automatically extract structured items from the message.")

    return {
        "items": items,
        "missing_details": missing_details,
        "needs_clarification": len(missing_details) > 0 or len(items) == 0,
        "clarification_questions": missing_details[:],
    }


def extract_order_request(
    *,
    db: Session,
    shop_id: int,
    message: str,
    language: str = "en",
    user_id: Optional[int] = None,
    role: str = "customer",
) -> dict[str, Any]:
    resolved_lang = normalize_assistant_language(language) if language else detect_regional_language(message)
    catalog = list(
        db.scalars(select(Product).where(Product.shop_id == shop_id, Product.active.is_(True))).all()
    )
    catalog_summary = [
        {"id": p.id, "name": p.name, "unit": p.unit, "aliases": json.loads(p.aliases_json or "[]")}
        for p in catalog
    ]

    used_gemini = False
    extracted: Optional[dict[str, Any]] = None
    system_prompt = PROMPT_PATH.read_text(encoding="utf-8") if PROMPT_PATH.exists() else ""
    user_prompt = json.dumps({
        "language": resolved_lang,
        "message": message,
        "shop_catalog": catalog_summary,
    }, ensure_ascii=False)

    raw_llm = generate_json(system_prompt, user_prompt)
    if raw_llm is not None:
        try:
            validated = _LLMExtraction.model_validate(raw_llm)
            extracted = validated.model_dump()
            used_gemini = True
        except ValidationError:
            extracted = None

    if extracted is None:
        extracted = _fallback_extract(message, catalog)

    match_info = match_requested_items(db, shop_id, extracted["items"])
    # Map unambiguously matched products to canonical shop product names
    normalized_items = []
    for raw_item, match_row in zip(extracted["items"], match_info["matched_items"]):
        canonical_name = (
            match_row["product"]["name"]
            if match_row["product"] is not None
            else raw_item["product_name"]
        )
        normalized_items.append({
            "product_name": canonical_name,
            "quantity": raw_item["quantity"],
            "unit": raw_item["unit"],
            "confidence": raw_item.get("confidence", 0.85),
            "match_status": match_row["status"],
            "candidates": [c["name"] for c in match_row["candidates"]],
        })

    clarifications = list(dict.fromkeys(extracted["clarification_questions"] + match_info["clarification_questions"]))
    needs_clarification = bool(extracted["needs_clarification"] or match_info["needs_clarification"])

    result = {
        "language": resolved_lang,
        "items": normalized_items,
        "missing_details": extracted["missing_details"],
        "needs_clarification": needs_clarification,
        "clarification_questions": clarifications,
        "used_gemini": used_gemini,
    }

    db.add(
        AIInteraction(
            shop_id=shop_id,
            user_id=user_id,
            role=role,
            feature="extract_request",
            language=resolved_lang,
            prompt_text=message,
            response_json=json.dumps(result, ensure_ascii=False),
            used_gemini=used_gemini,
        )
    )
    db.flush()
    return result
