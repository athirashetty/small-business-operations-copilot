"""Centralized backend-only Gemini client with safe deterministic fallback."""
from __future__ import annotations

import json
import os
import re
from typing import Any, Optional

from backend.app.config import get_settings


def is_gemini_configured() -> bool:
    return bool(get_settings().gemini_api_key)


def _strip_json_fences(raw: str) -> str:
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def generate_json(system_prompt: str, user_prompt: str) -> Optional[dict[str, Any]]:
    """Call Gemini API expecting JSON output. Returns None if unconfigured or on error."""
    settings = get_settings()
    api_key = settings.gemini_api_key or os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None
    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model=settings.gemini_model,
            contents=f"{system_prompt}\n\n---\n{user_prompt}",
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.1,
            ),
        )
        text = getattr(response, "text", None) or ""
        if not text.strip():
            return None
        parsed = json.loads(_strip_json_fences(text))
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        return None


def generate_text(system_prompt: str, user_prompt: str) -> Optional[str]:
    """Call Gemini API for natural-language guidance. Returns None if unconfigured or on error."""
    settings = get_settings()
    api_key = settings.gemini_api_key or os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None
    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model=settings.gemini_model,
            contents=f"{system_prompt}\n\n---\n{user_prompt}",
            config=types.GenerateContentConfig(temperature=0.3),
        )
        text = getattr(response, "text", None)
        return text.strip() if text and text.strip() else None
    except Exception:
        return None
