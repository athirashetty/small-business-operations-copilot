"""Provider-independent voice transcription and in-memory correction history."""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Mapping, Optional, Protocol, Union

try:
    from input.language_helpers import (
        detect_language,
        get_language_name,
        get_speech_locale,
        normalize_language,
    )
except ModuleNotFoundError:
    from language_helpers import (
        detect_language,
        get_language_name,
        get_speech_locale,
        normalize_language,
    )

SUPPORTED_AUDIO_FORMATS: tuple[str, ...] = (
    ".wav",
    ".mp3",
    ".m4a",
    ".ogg",
    ".webm",
    ".flac",
)

AudioSource = Union[str, Path, bytes, bytearray]


class TranscriptionError(Exception):
    """Raised when audio transcription fails or returns invalid output."""


class AudioValidationError(ValueError, TranscriptionError):
    """Raised when the supplied audio file or byte payload is invalid."""


def _utc_now_iso() -> str:
    """Return the current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).isoformat()


def clean_transcript(text: str) -> str:
    """Normalize surrounding and internal whitespace in a transcript string."""
    if not isinstance(text, str):
        raise TypeError("Transcript text must be a string.")
    return " ".join(text.split())


def validate_audio_input(
    audio_source: AudioSource,
    *,
    audio_format: Optional[str] = None,
) -> tuple[str, str]:
    """Validate an audio path or byte buffer and return (source_label, extension)."""
    if isinstance(audio_source, (bytes, bytearray)):
        if len(audio_source) == 0:
            raise AudioValidationError("Audio data cannot be empty.")
        if not isinstance(audio_format, str) or not audio_format.strip():
            raise AudioValidationError(
                "audio_format is required when passing raw audio bytes."
            )
        ext = audio_format.strip().lower()
        if not ext.startswith("."):
            ext = f".{ext}"
        if ext not in SUPPORTED_AUDIO_FORMATS:
            raise AudioValidationError(f"Unsupported audio format: {ext}")
        return f"<bytes:{ext}>", ext

    if isinstance(audio_source, (str, Path)):
        if isinstance(audio_source, str) and not audio_source.strip():
            raise AudioValidationError("Audio file path cannot be empty.")
        path = Path(audio_source)
        ext = path.suffix.lower()
        if ext not in SUPPORTED_AUDIO_FORMATS:
            raise AudioValidationError(f"Unsupported audio format: {ext or '(none)'}")
        if not path.exists() or not path.is_file():
            raise AudioValidationError(f"Audio file not found: {path}")
        if path.stat().st_size == 0:
            raise AudioValidationError(f"Audio file is empty: {path}")
        return str(path), ext

    raise TypeError("audio_source must be a file path (str or Path) or bytes.")


class TranscriptionBackend(Protocol):
    """Protocol for pluggable speech-to-text providers."""

    name: str

    def transcribe(
        self,
        audio_source: AudioSource,
        *,
        language: str,
        speech_locale: str,
        prompt: Optional[str] = None,
    ) -> Union[str, Mapping[str, Any]]:
        """Transcribe audio_source and return raw text or a result mapping."""
        ...


class MockTranscriptionBackend:
    """Provider-independent mock backend for offline development and testing."""

    name = "mock"

    def __init__(
        self,
        responses: Optional[Mapping[str, Union[str, Mapping[str, Any]]]] = None,
        *,
        default_text: str = "2 kg rice and 1 packet sugar",
        confidence: float = 0.95,
        raise_error: Optional[Exception] = None,
    ) -> None:
        self.responses = dict(responses or {})
        self.default_text = default_text
        self.confidence = confidence
        self.raise_error = raise_error
        self.calls: list[dict[str, Any]] = []

    def transcribe(
        self,
        audio_source: AudioSource,
        *,
        language: str,
        speech_locale: str,
        prompt: Optional[str] = None,
    ) -> Union[str, Mapping[str, Any]]:
        """Return a deterministic mock transcript and record the call metadata."""
        self.calls.append(
            {
                "audio_source": audio_source,
                "language": language,
                "speech_locale": speech_locale,
                "prompt": prompt,
            }
        )
        if self.raise_error is not None:
            raise self.raise_error

        candidate_keys: list[str] = []
        if isinstance(audio_source, (str, Path)):
            path = Path(audio_source)
            candidate_keys.extend([str(audio_source), path.name, path.stem])
        candidate_keys.append(language)

        for key in candidate_keys:
            if key in self.responses:
                return self.responses[key]

        return {
            "text": self.default_text,
            "confidence": self.confidence,
        }


@dataclass
class TranscriptionResult:
    """Structured result for both voice transcripts and typed customer enquiries."""

    raw_text: str
    language: str
    language_name: str
    speech_locale: str
    input_mode: str = "voice"
    backend_name: str = "mock"
    corrected_text: Optional[str] = None
    reviewed: bool = False
    confidence: Optional[float] = None
    audio_source: Optional[str] = None
    audio_format: Optional[str] = None
    created_at: str = field(default_factory=_utc_now_iso)

    @property
    def effective_text(self) -> str:
        """Return the reviewed text if present, otherwise the original raw text."""
        return self.corrected_text if self.corrected_text is not None else self.raw_text

    def to_dict(self) -> dict[str, Any]:
        """Serialize the transcription result into a plain dictionary."""
        return {
            "raw_text": self.raw_text,
            "corrected_text": self.corrected_text,
            "effective_text": self.effective_text,
            "reviewed": self.reviewed,
            "language": self.language,
            "language_name": self.language_name,
            "speech_locale": self.speech_locale,
            "input_mode": self.input_mode,
            "backend_name": self.backend_name,
            "confidence": self.confidence,
            "audio_source": self.audio_source,
            "audio_format": self.audio_format,
            "created_at": self.created_at,
        }


@dataclass(frozen=True)
class CorrectionEntry:
    """Single shopkeeper review edit comparing raw and corrected transcript text."""

    original_text: str
    corrected_text: str
    language: str
    speech_locale: str
    created_at: str = field(default_factory=_utc_now_iso)
    request_id: Optional[str] = None
    notes: Optional[str] = None

    def to_dict(self) -> dict[str, Any]:
        """Serialize the correction entry into a plain dictionary."""
        return {
            "original_text": self.original_text,
            "corrected_text": self.corrected_text,
            "language": self.language,
            "speech_locale": self.speech_locale,
            "created_at": self.created_at,
            "request_id": self.request_id,
            "notes": self.notes,
        }


class CorrectionHistory:
    """Simple in-memory log of shopkeeper transcript corrections for Phase 1.

    Corrections are recorded for audit and future phases only; they are never
    applied automatically to new customer requests.
    """

    def __init__(self) -> None:
        self._entries: list[CorrectionEntry] = []

    def record(
        self,
        original_text: str,
        corrected_text: str,
        *,
        language: Optional[str] = None,
        request_id: Optional[str] = None,
        notes: Optional[str] = None,
    ) -> Optional[CorrectionEntry]:
        """Record a correction if the reviewed text differs from the original text."""
        original = clean_transcript(original_text)
        corrected = clean_transcript(corrected_text)
        if not original:
            raise ValueError("Original text cannot be empty.")
        if not corrected:
            raise ValueError("Corrected text cannot be empty.")

        if original == corrected:
            return None

        resolved_language = (
            normalize_language(language)
            if language is not None
            else detect_language(corrected)
        )
        entry = CorrectionEntry(
            original_text=original,
            corrected_text=corrected,
            language=resolved_language,
            speech_locale=get_speech_locale(resolved_language),
            request_id=request_id,
            notes=notes,
        )
        self._entries.append(entry)
        return entry

    def list_entries(self, language: Optional[str] = None) -> list[CorrectionEntry]:
        """Return recorded entries, optionally filtered by language."""
        if language is None:
            return list(self._entries)
        normalized = normalize_language(language)
        return [entry for entry in self._entries if entry.language == normalized]

    def clear(self) -> None:
        """Remove all in-memory correction entries."""
        self._entries.clear()

    def __len__(self) -> int:
        return len(self._entries)


def _extract_backend_payload(
    raw_response: Union[str, Mapping[str, Any]],
) -> tuple[str, Optional[float], Optional[str]]:
    """Normalize plain-text or dict responses returned by a transcription backend."""
    if isinstance(raw_response, str):
        return raw_response, None, None

    if isinstance(raw_response, Mapping):
        text = raw_response.get("text")
        if not isinstance(text, str):
            raise TranscriptionError("Backend mapping response must contain a 'text' string.")
        confidence = raw_response.get("confidence")
        if confidence is not None and not isinstance(confidence, (int, float)):
            raise TranscriptionError("Backend 'confidence' must be numeric when provided.")
        detected = raw_response.get("language") or raw_response.get("detected_language")
        if detected is not None and not isinstance(detected, str):
            raise TranscriptionError("Backend detected language must be a string.")
        return text, float(confidence) if confidence is not None else None, detected

    raise TranscriptionError("Transcription backend must return a string or mapping.")


class VoiceTranscriber:
    """Coordinates audio validation, pluggable transcription, and shopkeeper review."""

    def __init__(
        self,
        backend: Optional[TranscriptionBackend] = None,
        *,
        default_language: str = "en",
        correction_history: Optional[CorrectionHistory] = None,
    ) -> None:
        self.backend: TranscriptionBackend = backend or MockTranscriptionBackend()
        self.default_language = normalize_language(default_language)
        self.correction_history = correction_history

    def transcribe(
        self,
        audio_source: AudioSource,
        *,
        language: Optional[str] = None,
        audio_format: Optional[str] = None,
        prompt: Optional[str] = None,
    ) -> TranscriptionResult:
        """Validate audio, call the configured backend, and return an unreviewed result."""
        source_label, ext = validate_audio_input(
            audio_source, audio_format=audio_format
        )
        hint_language = (
            normalize_language(language)
            if language is not None
            else self.default_language
        )
        hint_locale = get_speech_locale(hint_language)

        backend_name = getattr(self.backend, "name", type(self.backend).__name__)
        try:
            raw_response = self.backend.transcribe(
                audio_source,
                language=hint_language,
                speech_locale=hint_locale,
                prompt=prompt,
            )
        except TranscriptionError:
            raise
        except Exception as exc:
            raise TranscriptionError(
                f"Transcription failed via backend '{backend_name}': {exc}"
            ) from exc

        raw_text, confidence, backend_language = _extract_backend_payload(raw_response)
        cleaned_text = clean_transcript(raw_text)
        if not cleaned_text:
            raise TranscriptionError("Transcription backend returned empty text.")

        if backend_language is not None:
            resolved_language = normalize_language(backend_language)
        elif language is not None:
            resolved_language = hint_language
        else:
            resolved_language = detect_language(cleaned_text, default=hint_language)

        # Shopkeeper must review every voice transcript; never auto-apply past corrections.
        return TranscriptionResult(
            raw_text=cleaned_text,
            language=resolved_language,
            language_name=get_language_name(resolved_language),
            speech_locale=get_speech_locale(resolved_language),
            input_mode="voice",
            backend_name=backend_name,
            corrected_text=None,
            reviewed=False,
            confidence=confidence,
            audio_source=source_label,
            audio_format=ext,
        )

    def review_transcript(
        self,
        result: TranscriptionResult,
        corrected_text: Optional[str] = None,
        *,
        request_id: Optional[str] = None,
        notes: Optional[str] = None,
    ) -> TranscriptionResult:
        """Finalize a transcript after shopkeeper review and log any manual edits."""
        if corrected_text is None:
            reviewed_text = result.raw_text
        else:
            reviewed_text = clean_transcript(corrected_text)
            if not reviewed_text:
                raise ValueError("Reviewed transcript text cannot be empty.")

        if self.correction_history is not None and reviewed_text != result.raw_text:
            self.correction_history.record(
                result.raw_text,
                reviewed_text,
                language=result.language,
                request_id=request_id,
                notes=notes,
            )

        return replace(
            result,
            corrected_text=reviewed_text,
            reviewed=True,
        )


def transcribe_audio(
    audio_source: AudioSource,
    *,
    language: Optional[str] = None,
    audio_format: Optional[str] = None,
    backend: Optional[TranscriptionBackend] = None,
    prompt: Optional[str] = None,
) -> TranscriptionResult:
    """Convenience function to transcribe a single audio file or byte buffer."""
    transcriber = VoiceTranscriber(backend=backend)
    return transcriber.transcribe(
        audio_source,
        language=language,
        audio_format=audio_format,
        prompt=prompt,
    )


def prepare_typed_input(
    text: str,
    *,
    language: Optional[str] = None,
) -> TranscriptionResult:
    """Prepare a manually typed customer enquiry without modifying it via history."""
    cleaned = clean_transcript(text)
    if not cleaned:
        raise ValueError("Typed input text cannot be empty.")

    resolved_language = (
        normalize_language(language)
        if language is not None
        else detect_language(cleaned)
    )
    return TranscriptionResult(
        raw_text=cleaned,
        language=resolved_language,
        language_name=get_language_name(resolved_language),
        speech_locale=get_speech_locale(resolved_language),
        input_mode="typed",
        backend_name="typed",
        corrected_text=cleaned,
        reviewed=True,
    )
