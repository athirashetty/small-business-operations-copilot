"""Language normalization, speech locale mapping, and script detection helpers."""

from __future__ import annotations

import re
from typing import Optional

SUPPORTED_LANGUAGES: dict[str, str] = {
    "en": "English",
    "hi": "Hindi",
    "kn": "Kannada",
}

SPEECH_LOCALES: dict[str, str] = {
    "en": "en-IN",
    "hi": "hi-IN",
    "kn": "kn-IN",
}

LANGUAGE_ALIASES: dict[str, str] = {
    "en": "en",
    "eng": "en",
    "english": "en",
    "hi": "hi",
    "hin": "hi",
    "hindi": "hi",
    "हिंदी": "hi",
    "हिन्दी": "hi",
    "kn": "kn",
    "kan": "kn",
    "kannada": "kn",
    "ಕನ್ನಡ": "kn",
}

_LOCALE_SUBTAG_RE = re.compile(r"^[a-z0-9]{2,4}$")


def get_supported_languages() -> dict[str, str]:
    """Return the languages supported by Dukaan Saathi."""
    return SUPPORTED_LANGUAGES.copy()


def get_supported_locales() -> dict[str, str]:
    """Return the speech-recognition BCP-47 locales for supported languages."""
    return SPEECH_LOCALES.copy()


def normalize_language(language: Optional[str]) -> str:
    """Normalize a language code, name, or regional locale to 'en', 'hi', or 'kn'."""
    if language is None:
        return "en"
    if not isinstance(language, str):
        raise TypeError("Language must be a string or None.")

    cleaned = language.strip().lower().replace("_", "-")
    if not cleaned:
        return "en"

    if cleaned in LANGUAGE_ALIASES:
        return LANGUAGE_ALIASES[cleaned]

    if "-" in cleaned:
        parts = cleaned.split("-")
        primary, subtags = parts[0], parts[1:]
        if primary in LANGUAGE_ALIASES and all(_LOCALE_SUBTAG_RE.match(tag) for tag in subtags):
            return LANGUAGE_ALIASES[primary]

    raise ValueError(f"Unsupported language: {cleaned}")


def is_supported_language(language: Optional[str]) -> bool:
    """Return True when the given non-empty language value is supported."""
    if not isinstance(language, str) or not language.strip():
        return False
    try:
        normalize_language(language)
    except ValueError:
        return False
    return True


def get_language_name(language: Optional[str]) -> str:
    """Return the display name of a supported language."""
    code = normalize_language(language)
    return SUPPORTED_LANGUAGES[code]


def get_speech_locale(language: Optional[str]) -> str:
    """Return the speech-recognition locale (for example 'hi-IN') for a language."""
    code = normalize_language(language)
    return SPEECH_LOCALES[code]


def detect_language(text: Optional[str], default: str = "en") -> str:
    """Detect 'hi', 'kn', or 'en' from Unicode script characters in text."""
    fallback = normalize_language(default)
    if text is None:
        return fallback
    if not isinstance(text, str):
        raise TypeError("Text must be a string or None.")

    if not text.strip():
        return fallback

    devanagari_count = 0
    kannada_count = 0
    latin_count = 0

    for ch in text:
        codepoint = ord(ch)
        if 0x0900 <= codepoint <= 0x097F:
            devanagari_count += 1
        elif 0x0C80 <= codepoint <= 0x0CFF:
            kannada_count += 1
        elif ("a" <= ch <= "z") or ("A" <= ch <= "Z"):
            latin_count += 1

    # Prioritize native script when code-switched text mixes English units/words with Hindi/Kannada.
    if devanagari_count > 0 or kannada_count > 0:
        if devanagari_count >= kannada_count:
            return "hi"
        return "kn"

    if latin_count > 0:
        return "en"

    return fallback
