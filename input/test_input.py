"""Unit tests for Dukaan Saathi Phase 1 input helpers and transcription."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from input.language_helpers import (
    detect_language,
    get_language_name,
    get_speech_locale,
    get_supported_languages,
    get_supported_locales,
    is_supported_language,
    normalize_language,
)
from input.transcription import (
    AudioValidationError,
    CorrectionHistory,
    MockTranscriptionBackend,
    TranscriptionError,
    VoiceTranscriber,
    clean_transcript,
    prepare_typed_input,
    transcribe_audio,
    validate_audio_input,
)


class CustomStubBackend:
    """Custom pluggable backend returning plain text strings."""

    name = "custom_stub"

    def __init__(self, text: str) -> None:
        self.text = text
        self.last_call: dict[str, object] | None = None

    def transcribe(
        self,
        audio_source,
        *,
        language: str,
        speech_locale: str,
        prompt: str | None = None,
    ) -> str:
        self.last_call = {
            "audio_source": audio_source,
            "language": language,
            "speech_locale": speech_locale,
            "prompt": prompt,
        }
        return self.text


class LanguageHelpersTests(unittest.TestCase):
    def test_supported_mappings_return_copies(self) -> None:
        langs = get_supported_languages()
        locales = get_supported_locales()
        langs["ta"] = "Tamil"
        locales["ta"] = "ta-IN"

        self.assertEqual(
            get_supported_languages(),
            {"en": "English", "hi": "Hindi", "kn": "Kannada"},
        )
        self.assertEqual(
            get_supported_locales(),
            {"en": "en-IN", "hi": "hi-IN", "kn": "kn-IN"},
        )

    def test_normalize_language_codes_aliases_and_locales(self) -> None:
        self.assertEqual(normalize_language(None), "en")
        self.assertEqual(normalize_language(""), "en")
        self.assertEqual(normalize_language("   "), "en")
        self.assertEqual(normalize_language("EN"), "en")
        self.assertEqual(normalize_language("English"), "en")
        self.assertEqual(normalize_language("en-IN"), "en")
        self.assertEqual(normalize_language("en_US"), "en")
        self.assertEqual(normalize_language("Hindi"), "hi")
        self.assertEqual(normalize_language("hi-IN"), "hi")
        self.assertEqual(normalize_language("हिन्दी"), "hi")
        self.assertEqual(normalize_language("हिंदी"), "hi")
        self.assertEqual(normalize_language("Kannada"), "kn")
        self.assertEqual(normalize_language("kn_IN"), "kn")
        self.assertEqual(normalize_language("ಕನ್ನಡ"), "kn")

    def test_normalize_language_invalid_inputs(self) -> None:
        with self.assertRaises(ValueError):
            normalize_language("fr")
        with self.assertRaises(ValueError):
            normalize_language("ta-IN")
        with self.assertRaises(ValueError):
            normalize_language("en-invalidtag")
        with self.assertRaises(TypeError):
            normalize_language(123)  # type: ignore[arg-type]

    def test_is_supported_language_and_display_helpers(self) -> None:
        self.assertTrue(is_supported_language("en"))
        self.assertTrue(is_supported_language("hi-IN"))
        self.assertTrue(is_supported_language("Kannada"))
        self.assertFalse(is_supported_language(""))
        self.assertFalse(is_supported_language("   "))
        self.assertFalse(is_supported_language(None))
        self.assertFalse(is_supported_language("fr"))

        self.assertEqual(get_language_name("kn-IN"), "Kannada")
        self.assertEqual(get_speech_locale("en"), "en-IN")
        self.assertEqual(get_speech_locale("hindi"), "hi-IN")
        self.assertEqual(get_speech_locale("kn"), "kn-IN")

    def test_detect_language_from_scripts(self) -> None:
        self.assertEqual(detect_language("Need 5 kg sugar and 2 packets salt"), "en")
        self.assertEqual(detect_language("मुझे 2 किलो चीनी चाहिए"), "hi")
        self.assertEqual(detect_language("ನನಗೆ 5 ಕೆಜಿ ಅಕ್ಕಿ ಬೇಕು"), "kn")
        self.assertEqual(detect_language("2 kg atta भेज दो"), "hi")
        self.assertEqual(detect_language("5 kg akki ಕೊಡಿ"), "kn")
        self.assertEqual(detect_language("12345", default="hi"), "hi")
        self.assertEqual(detect_language("", default="kn"), "kn")


class AudioValidationAndTranscriptionTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp_dir.cleanup)
        self.sample_wav = Path(self.temp_dir.name) / "enquiry.wav"
        self.sample_wav.write_bytes(b"RIFF\x00\x00\x00\x00WAVEfmt ")

    def test_clean_transcript(self) -> None:
        self.assertEqual(clean_transcript("  2  kg   rice \n please  "), "2 kg rice please")
        with self.assertRaises(TypeError):
            clean_transcript(None)  # type: ignore[arg-type]

    def test_validate_audio_input_file_and_bytes(self) -> None:
        label, ext = validate_audio_input(self.sample_wav)
        self.assertEqual(label, str(self.sample_wav))
        self.assertEqual(ext, ".wav")

        bytes_label, bytes_ext = validate_audio_input(b"fake-audio", audio_format="mp3")
        self.assertEqual(bytes_label, "<bytes:.mp3>")
        self.assertEqual(bytes_ext, ".mp3")

        empty_wav = Path(self.temp_dir.name) / "empty.wav"
        empty_wav.write_bytes(b"")
        with self.assertRaises(AudioValidationError):
            validate_audio_input(empty_wav)

        with self.assertRaises(AudioValidationError):
            validate_audio_input(Path(self.temp_dir.name) / "missing.wav")

        bad_ext = Path(self.temp_dir.name) / "notes.txt"
        bad_ext.write_text("hello", encoding="utf-8")
        with self.assertRaises(AudioValidationError):
            validate_audio_input(bad_ext)

        with self.assertRaises(AudioValidationError):
            validate_audio_input(b"")

        with self.assertRaises(AudioValidationError):
            validate_audio_input(b"fake-audio")

    def test_mock_transcriber_passes_locale_and_requires_review(self) -> None:
        backend = MockTranscriptionBackend(
            responses={
                "hi": {"text": "  दो किलो   चीनी चाहिए  ", "confidence": 0.92},
            }
        )
        transcriber = VoiceTranscriber(backend=backend)
        result = transcriber.transcribe(self.sample_wav, language="Hindi")

        self.assertEqual(len(backend.calls), 1)
        self.assertEqual(backend.calls[0]["language"], "hi")
        self.assertEqual(backend.calls[0]["speech_locale"], "hi-IN")
        self.assertEqual(result.raw_text, "दो किलो चीनी चाहिए")
        self.assertIsNone(result.corrected_text)
        self.assertEqual(result.effective_text, "दो किलो चीनी चाहिए")
        self.assertFalse(result.reviewed)
        self.assertEqual(result.language, "hi")
        self.assertEqual(result.language_name, "Hindi")
        self.assertEqual(result.speech_locale, "hi-IN")
        self.assertEqual(result.backend_name, "mock")
        self.assertEqual(result.input_mode, "voice")

    def test_pluggable_custom_backend_and_auto_language_detection(self) -> None:
        stub = CustomStubBackend("ನನಗೆ 3 ಕೆಜಿ ಬೇಳೆ ಬೇಕು")
        result = transcribe_audio(
            b"audio-bytes",
            audio_format=".ogg",
            backend=stub,
        )

        self.assertIsNotNone(stub.last_call)
        self.assertEqual(stub.last_call["language"], "en")
        self.assertEqual(stub.last_call["speech_locale"], "en-IN")
        self.assertEqual(result.backend_name, "custom_stub")
        self.assertEqual(result.language, "kn")
        self.assertEqual(result.speech_locale, "kn-IN")
        self.assertFalse(result.reviewed)

    def test_backend_errors_raise_transcription_error(self) -> None:
        failing_backend = MockTranscriptionBackend(
            raise_error=RuntimeError("simulated timeout")
        )
        transcriber = VoiceTranscriber(backend=failing_backend)
        with self.assertRaises(TranscriptionError):
            transcriber.transcribe(self.sample_wav)

        empty_backend = MockTranscriptionBackend(default_text="   ")
        empty_transcriber = VoiceTranscriber(backend=empty_backend)
        with self.assertRaises(TranscriptionError):
            empty_transcriber.transcribe(self.sample_wav)

    def test_typed_input_stays_working_without_auto_correction(self) -> None:
        result = prepare_typed_input("  5   kg atta  and 2L oil  ")
        self.assertEqual(result.raw_text, "5 kg atta and 2L oil")
        self.assertEqual(result.corrected_text, "5 kg atta and 2L oil")
        self.assertTrue(result.reviewed)
        self.assertEqual(result.input_mode, "typed")
        self.assertEqual(result.language, "en")

        with self.assertRaises(ValueError):
            prepare_typed_input("   ")


class CorrectionHistoryTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp_dir.cleanup)
        self.sample_wav = Path(self.temp_dir.name) / "order.wav"
        self.sample_wav.write_bytes(b"RIFF\x00\x00\x00\x00WAVEfmt ")

    def test_review_records_correction_without_auto_applying_to_future_requests(self) -> None:
        history = CorrectionHistory()
        backend = MockTranscriptionBackend(default_text="5 kg ata")
        transcriber = VoiceTranscriber(backend=backend, correction_history=history)

        first = transcriber.transcribe(self.sample_wav, language="en")
        self.assertFalse(first.reviewed)

        reviewed = transcriber.review_transcript(
            first,
            "5 kg aashirvaad atta",
            request_id="req-101",
            notes="Clarified brand from customer",
        )
        self.assertTrue(reviewed.reviewed)
        self.assertEqual(reviewed.raw_text, "5 kg ata")
        self.assertEqual(reviewed.corrected_text, "5 kg aashirvaad atta")
        self.assertEqual(reviewed.effective_text, "5 kg aashirvaad atta")
        self.assertEqual(len(history), 1)

        entry = history.list_entries()[0]
        self.assertEqual(entry.original_text, "5 kg ata")
        self.assertEqual(entry.corrected_text, "5 kg aashirvaad atta")
        self.assertEqual(entry.language, "en")
        self.assertEqual(entry.speech_locale, "en-IN")
        self.assertEqual(entry.request_id, "req-101")

        # Subsequent voice or typed inputs must NOT auto-apply previous corrections.
        second = transcriber.transcribe(self.sample_wav, language="en")
        self.assertEqual(second.raw_text, "5 kg ata")
        self.assertIsNone(second.corrected_text)
        self.assertFalse(second.reviewed)

        typed = prepare_typed_input("5 kg ata")
        self.assertEqual(typed.raw_text, "5 kg ata")

    def test_accepting_transcript_unchanged_does_not_create_history_entry(self) -> None:
        history = CorrectionHistory()
        transcriber = VoiceTranscriber(
            backend=MockTranscriptionBackend(default_text="1 kg dal"),
            correction_history=history,
        )
        transcript = transcriber.transcribe(self.sample_wav)
        reviewed = transcriber.review_transcript(transcript)

        self.assertTrue(reviewed.reviewed)
        self.assertEqual(reviewed.corrected_text, "1 kg dal")
        self.assertEqual(len(history), 0)

    def test_history_filtering_and_clear(self) -> None:
        history = CorrectionHistory()
        history.record("1 kg chini", "1 kg sugar", language="en")
        history.record("दो किलो अता", "दो किलो आटा", language="hi-IN")
        history.record("same text", "same text", language="kn")

        self.assertEqual(len(history), 2)
        self.assertEqual(len(history.list_entries("Hindi")), 1)
        self.assertEqual(len(history.list_entries("en")), 1)
        self.assertEqual(len(history.list_entries("kn")), 0)

        history.clear()
        self.assertEqual(len(history), 0)


if __name__ == "__main__":
    unittest.main()
