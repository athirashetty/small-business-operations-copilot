"""WhatsApp communication helpers (click-to-chat wa.me links + Cloud API readiness)."""
from __future__ import annotations

import re
from urllib.parse import quote

from ..config import get_settings


def clean_phone_for_wa(phone: str | None) -> str:
    if not phone:
        return ""
    digits = re.sub(r"\D", "", phone)
    if len(digits) == 10:
        return f"91{digits}"
    return digits


def is_whatsapp_api_configured() -> bool:
    settings = get_settings()
    return bool(settings.whatsapp_business_token and settings.whatsapp_phone_number_id)


def build_whatsapp_link(phone: str | None, message: str) -> dict:
    cleaned = clean_phone_for_wa(phone)
    encoded = quote(message)
    url = f"https://wa.me/{cleaned}?text={encoded}" if cleaned else f"https://wa.me/?text={encoded}"
    api_configured = is_whatsapp_api_configured()
    return {
        "phone": cleaned or None,
        "message": message,
        "click_to_chat_url": url,
        "business_api_configured": api_configured,
        "delivery_mode": "click_to_chat",
        "notice": (
            "WhatsApp click-to-chat link prepared. Opening this link opens WhatsApp with a prefilled draft; message is not automatically delivered until sent."
            if not api_configured
            else "WhatsApp Business API credentials detected; click-to-chat draft is also available."
        ),
    }
