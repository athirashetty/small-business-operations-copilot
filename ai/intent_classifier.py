"""Intent classification and entity extraction for shopkeeper voice/text commands."""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, ValidationError

from .gemini_client import generate_json
from .multilingual import detect_regional_language

PROMPT_PATH = Path(__file__).resolve().parent / "prompts" / "voice_commands.txt"

IntentType = Literal[
    "add_credit",
    "record_payment",
    "add_stock",
    "record_sale",
    "query_unpaid",
    "query_sales",
    "remind_payment",
    "general_question",
]

KANNADA_NUMBER_WORDS: dict[str, float] = {
    "ನೂರು": 100.0,
    "ಇನ್ನೂರು": 200.0,
    "ಮುನ್ನೂರು": 300.0,
    "ನಾನ್ನೂರು": 400.0,
    "ಐನೂರು": 500.0,
    "ಆರುನೂರು": 600.0,
    "ಸಾವಿರ": 1000.0,
    "ಒಂದು ಸಾವಿರ": 1000.0,
    "ಎರಡು ಸಾವಿರ": 2000.0,
    "ಹತ್ತು": 10.0,
    "ಐದು": 5.0,
    "ಎರಡು": 2.0,
    "ಒಂದು": 1.0,
}

HINDI_NUMBER_WORDS: dict[str, float] = {
    "पांच सौ": 500.0, "पाँच सौ": 500.0, "paanch sau": 500.0,
    "एक हजार": 1000.0, "ek hazar": 1000.0, "do sau": 200.0, "sau": 100.0,
    "दस": 10.0, "पांच": 5.0, "दो": 2.0, "एक": 1.0,
}


class ParsedCommand(BaseModel):
    intent: IntentType = "general_question"
    customer_name: Optional[str] = None
    product_name: Optional[str] = None
    quantity: Optional[float] = Field(default=None, gt=0)
    unit: Optional[str] = None
    amount_rupees: Optional[float] = Field(default=None, gt=0)
    notes: Optional[str] = None
    clarification_needed: bool = False
    clarification_question: Optional[str] = None
    used_gemini: bool = False


def _extract_amount_or_number(text: str) -> Optional[float]:
    m = re.search(r"(\d+(?:\.\d+)?)", text)
    if m:
        return float(m.group(1))
    lowered = text.lower()
    for word, val in sorted({**KANNADA_NUMBER_WORDS, **HINDI_NUMBER_WORDS}.items(), key=lambda kv: len(kv[0]), reverse=True):
        if word in lowered:
            return val
    return None


def _extract_customer_name(text: str) -> Optional[str]:
    # English patterns: "for Ramesh", "from Ramesh", "to Suresh"
    m = re.search(r"\b(?:for|from|to)\s+([A-Za-z][A-Za-z .]{1,35}?)(?:\s+(?:for|to|pay|rupees|rs|₹|\d)|$)", text, re.IGNORECASE)
    if m:
        candidate = m.group(1).strip()
        if candidate.lower() not in ("today", "inventory", "stock", "pay"):
            return candidate
    # Remind pattern: "Remind Suresh to pay..."
    m2 = re.search(r"\bremind\s+([A-Za-z][A-Za-z .]{1,35}?)\s+(?:to|about|for|\d|$)", text, re.IGNORECASE)
    if m2:
        return m2.group(1).strip()
    # Kannada dative suffix: "<name>ಗೆ" or "<name>‌ಗೆ" (e.g., ರಮೇಶ್‌ಗೆ)
    m_kn = re.search(r"([\u0C80-\u0CFF]+?)\u200c?ಗೆ\b", text)
    if m_kn:
        return m_kn.group(1).strip()
    return None


def _fallback_classify(text: str) -> ParsedCommand:
    lower = text.lower()
    amt = _extract_amount_or_number(text)
    cust = _extract_customer_name(text)

    if any(k in lower for k in ("udhaar", "udhar", "credit", "ಉಧಾರ್", "उधार")):
        if any(k in lower for k in ("paid", "payment", "received", "ಜಮಾ", "जमा")):
            return ParsedCommand(
                intent="record_payment",
                customer_name=cust,
                amount_rupees=amt,
                clarification_needed=(cust is None or amt is None),
                clarification_question=None if (cust and amt) else "Please specify both customer name and payment amount.",
            )
        return ParsedCommand(
            intent="add_credit",
            customer_name=cust,
            amount_rupees=amt,
            clarification_needed=(cust is None or amt is None),
            clarification_question=None if (cust and amt) else "Please specify both customer name and credit amount.",
        )

    if any(k in lower for k in ("remind", "reminder", "ನೆನಪಿಸು", "याद")):
        return ParsedCommand(
            intent="remind_payment",
            customer_name=cust,
            amount_rupees=amt,
            clarification_needed=(cust is None),
            clarification_question=None if cust else "Which customer should receive the payment reminder?",
        )

    if any(k in lower for k in ("haven't paid", "not paid", "unpaid", "pending payment", "outstanding", "baki", "ಬಾಕಿ")):
        return ParsedCommand(intent="query_unpaid")

    if any(k in lower for k in ("how much did i sell", "sales today", "total sales", "revenue")):
        return ParsedCommand(intent="query_sales")

    if any(k in lower for k in ("to inventory", "to stock", "add stock", "restock")) or (
        "add" in lower and re.search(r"\b(kg|kilo|litre|liter|pack|packet|piece|box)\b", lower)
    ):
        m = re.search(
            r"(\d+(?:\.\d+)?)\s*(kg|kilo|litre|liter|litres|pack|packet|packets|piece|pieces|box|bottle)\s+(?:of\s+)?([A-Za-z ]+?)(?:\s+to\s+(?:inventory|stock)|$)",
            text,
            re.IGNORECASE,
        )
        if m:
            return ParsedCommand(
                intent="add_stock",
                quantity=float(m.group(1)),
                unit=m.group(2),
                product_name=m.group(3).strip(),
            )
        return ParsedCommand(
            intent="add_stock",
            clarification_needed=True,
            clarification_question="Specify quantity, unit, and product name (e.g. 'Add 10 kg rice to inventory').",
        )

    if any(k in lower for k in ("record", "sale", "sold")) and amt is not None:
        return ParsedCommand(
            intent="record_sale",
            amount_rupees=amt,
            customer_name=cust,
        )

    if any(k in lower for k in ("payment", "paid")) and cust and amt:
        return ParsedCommand(intent="record_payment", customer_name=cust, amount_rupees=amt)

    return ParsedCommand(intent="general_question", notes=text)


def classify_command(command_text: str, language: Optional[str] = None) -> tuple[ParsedCommand, str]:
    lang = language or detect_regional_language(command_text)
    system_prompt = PROMPT_PATH.read_text(encoding="utf-8") if PROMPT_PATH.exists() else ""
    raw_llm = generate_json(
        system_prompt,
        json.dumps({"language": lang, "command": command_text}, ensure_ascii=False),
    )
    if raw_llm is not None:
        try:
            parsed = ParsedCommand.model_validate({**raw_llm, "used_gemini": True})
            return parsed, lang
        except ValidationError:
            pass
    return _fallback_classify(command_text), lang
