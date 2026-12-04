"""Multilingual language capabilities & script detection (EN, HI, KN, TA, TE, MR, ML, Tulu)."""
from __future__ import annotations

from typing import Optional

from input.language_helpers import detect_language as detect_core_language

SUPPORTED_ASSISTANT_LANGUAGES: dict[str, dict[str, object]] = {
    "en": {"code": "en", "name": "English", "speech_locale": "en-IN", "browser_voice_supported": True},
    "hi": {"code": "hi", "name": "Hindi (हिन्दी)", "speech_locale": "hi-IN", "browser_voice_supported": True},
    "kn": {"code": "kn", "name": "Kannada (ಕನ್ನಡ)", "speech_locale": "kn-IN", "browser_voice_supported": True},
    "ta": {"code": "ta", "name": "Tamil (தமிழ்)", "speech_locale": "ta-IN", "browser_voice_supported": True},
    "te": {"code": "te", "name": "Telugu (తెలుగు)", "speech_locale": "te-IN", "browser_voice_supported": True},
    "mr": {"code": "mr", "name": "Marathi (मराठी)", "speech_locale": "mr-IN", "browser_voice_supported": True},
    "ml": {"code": "ml", "name": "Malayalam (മലയാളം)", "speech_locale": "ml-IN", "browser_voice_supported": True},
    "tcy": {
        "code": "tcy",
        "name": "Tulu (ತುಳು)",
        "speech_locale": None,
        "browser_voice_supported": False,
        "fallback_note": "Browser Web Speech API does not natively support Tulu; text input is fully supported.",
    },
}

ALIASES: dict[str, str] = {
    "en": "en", "english": "en",
    "hi": "hi", "hindi": "hi", "हिन्दी": "hi", "हिंदी": "hi",
    "kn": "kn", "kannada": "kn", "ಕನ್ನಡ": "kn",
    "ta": "ta", "tamil": "ta", "தமிழ்": "ta",
    "te": "te", "telugu": "te", "తెలుగు": "te",
    "mr": "mr", "marathi": "mr", "मराठी": "mr",
    "ml": "ml", "malayalam": "ml", "മലയാളം": "ml",
    "tcy": "tcy", "tulu": "tcy", "ತುಳು": "tcy",
}


def normalize_assistant_language(language: Optional[str]) -> str:
    if not language or not language.strip():
        return "en"
    key = language.strip().lower().split("-")[0].split("_")[0]
    return ALIASES.get(key, ALIASES.get(language.strip().lower(), "en"))


def detect_regional_language(text: str, default: str = "en") -> str:
    if not text or not text.strip():
        return normalize_assistant_language(default)
    for ch in text:
        cp = ord(ch)
        if 0x0B80 <= cp <= 0x0BFF:
            return "ta"
        if 0x0C00 <= cp <= 0x0C7F:
            return "te"
        if 0x0D00 <= cp <= 0x0D7F:
            return "ml"
    # Fallback to input/language_helpers for Devanagari / Kannada / English
    try:
        return detect_core_language(text, default="en" if default not in ("en", "hi", "kn") else default)
    except Exception:
        return normalize_assistant_language(default)


def list_language_capabilities() -> list[dict[str, object]]:
    return list(SUPPORTED_ASSISTANT_LANGUAGES.values())
