/**
 * Browser-side Web Speech API helper and review-state manager for Dukaan Saathi (Phase 2).
 * Runs entirely in the browser; does not call backend services or auto-approve orders.
 */
(function (root, factory) {
  const exported = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = exported;
  }
  root.DukaanBrowserSpeech = exported;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const SUPPORTED_SPEECH_LANGUAGES = Object.freeze({
    en: Object.freeze({ code: "en", label: "English", speechLocale: "en-IN" }),
    hi: Object.freeze({ code: "hi", label: "Hindi", speechLocale: "hi-IN" }),
    kn: Object.freeze({ code: "kn", label: "Kannada", speechLocale: "kn-IN" }),
  });

  const LANGUAGE_ALIASES = Object.freeze({
    en: "en",
    "en-in": "en",
    "en_in": "en",
    english: "en",
    hi: "hi",
    "hi-in": "hi",
    "hi_in": "hi",
    hindi: "hi",
    kn: "kn",
    "kn-in": "kn",
    "kn_in": "kn",
    kannada: "kn",
  });

  function cleanText(text) {
    if (typeof text !== "string") {
      return "";
    }
    return text.trim().replace(/\s+/g, " ");
  }

  function normalizeLanguageCode(language) {
    if (language === null || language === undefined) {
      return "en";
    }
    if (typeof language !== "string") {
      throw new TypeError("Language must be a string.");
    }
    const cleaned = language.trim().toLowerCase();
    if (!cleaned) {
      return "en";
    }
    if (Object.prototype.hasOwnProperty.call(LANGUAGE_ALIASES, cleaned)) {
      return LANGUAGE_ALIASES[cleaned];
    }
    throw new Error("Unsupported language: " + language);
  }

  function getSpeechLocale(language) {
    const code = normalizeLanguageCode(language);
    return SUPPORTED_SPEECH_LANGUAGES[code].speechLocale;
  }

  function getSupportedSpeechLanguages() {
    return Object.keys(SUPPORTED_SPEECH_LANGUAGES).map(function (code) {
      return Object.assign({}, SUPPORTED_SPEECH_LANGUAGES[code]);
    });
  }

  function getSpeechRecognitionConstructor(win) {
    const target = win || (typeof window !== "undefined" ? window : null);
    if (!target) {
      return null;
    }
    return target.SpeechRecognition || target.webkitSpeechRecognition || null;
  }

  function isSpeechRecognitionSupported(win) {
    return Boolean(getSpeechRecognitionConstructor(win));
  }

  function formatSpeechError(errorCode) {
    switch (errorCode) {
      case "not-allowed":
      case "service-not-allowed":
        return "Microphone permission was denied. Typed input remains available below.";
      case "no-speech":
        return "No speech detected. Try speaking again or type the customer enquiry below.";
      case "audio-capture":
        return "No microphone was detected. Typed input remains available below.";
      case "network":
        return "Browser speech service encountered a network error. Typed input remains available below.";
      case "aborted":
        return "Voice listening stopped.";
      default:
        return (
          "Speech recognition error (" +
          (errorCode || "unknown") +
          "). Typed input remains available below."
        );
    }
  }

  /**
   * Tracks raw voice transcript separately from shopkeeper edits and enforces review reset.
   */
  function createEnquiryReviewState(initialLanguage) {
    let language = normalizeLanguageCode(initialLanguage || "en");
    let rawTranscript = "";
    let editedText = "";
    let inputMode = "typed";
    let reviewed = false;

    function getState() {
      const cleanedRaw = cleanText(rawTranscript);
      const cleanedEdited = cleanText(editedText);
      const langMeta = SUPPORTED_SPEECH_LANGUAGES[language];
      return {
        language: language,
        languageName: langMeta.label,
        speechLocale: langMeta.speechLocale,
        rawTranscript: rawTranscript,
        editedText: editedText,
        inputMode: inputMode,
        reviewed: reviewed,
        canConfirmReview: cleanedEdited.length > 0,
        canPreparePreview: reviewed && cleanedEdited.length > 0,
        hasEdits: Boolean(cleanedRaw) && cleanedEdited !== cleanedRaw,
      };
    }

    function setLanguage(nextLanguage) {
      language = normalizeLanguageCode(nextLanguage);
      reviewed = false;
      return getState();
    }

    function applyVoiceTranscript(transcriptText, options) {
      const opts = options || {};
      const cleaned = cleanText(transcriptText);
      if (!cleaned) {
        return getState();
      }

      if (opts.append && cleanText(rawTranscript)) {
        rawTranscript = cleanText(rawTranscript + " " + cleaned);
      } else {
        rawTranscript = cleaned;
      }

      if (opts.append && cleanText(editedText)) {
        editedText = cleanText(editedText + " " + cleaned);
      } else {
        editedText = cleaned;
      }

      inputMode = "voice";
      reviewed = false;
      return getState();
    }

    function setEditedText(nextText) {
      editedText = typeof nextText === "string" ? nextText : "";
      if (!cleanText(rawTranscript)) {
        inputMode = "typed";
      }
      reviewed = false;
      return getState();
    }

    function setReviewed(isChecked) {
      if (isChecked && !cleanText(editedText)) {
        reviewed = false;
      } else {
        reviewed = Boolean(isChecked);
      }
      return getState();
    }

    function clear() {
      rawTranscript = "";
      editedText = "";
      inputMode = "typed";
      reviewed = false;
      return getState();
    }

    function buildPreviewPayload() {
      const state = getState();
      const cleanedEdited = cleanText(state.editedText);
      if (!cleanedEdited) {
        throw new Error("Enquiry text cannot be empty.");
      }
      if (!state.reviewed) {
        throw new Error("Shopkeeper must review the transcript before preparing preview.");
      }

      const cleanedRaw = cleanText(state.rawTranscript);
      return {
        input_mode: state.inputMode,
        raw_transcript: cleanedRaw || null,
        reviewed_text: cleanedEdited,
        was_edited: Boolean(cleanedRaw) && cleanedEdited !== cleanedRaw,
        language: state.language,
        language_name: state.languageName,
        speech_locale: state.speechLocale,
        reviewed: true,
        submitted_to_backend: false,
        order_approved: false,
        captured_at: new Date().toISOString(),
      };
    }

    return {
      getState: getState,
      setLanguage: setLanguage,
      applyVoiceTranscript: applyVoiceTranscript,
      setEditedText: setEditedText,
      setReviewed: setReviewed,
      clear: clear,
      buildPreviewPayload: buildPreviewPayload,
    };
  }

  /**
   * Wraps window.SpeechRecognition / webkitSpeechRecognition with clean callbacks.
   */
  function createBrowserSpeechController(options) {
    const opts = options || {};
    const targetWindow = opts.windowObj || (typeof window !== "undefined" ? window : null);
    let language = normalizeLanguageCode(opts.language || "en");
    let listening = false;
    let recognition = null;
    let sessionFinalParts = [];

    function emitStatus(status, message) {
      if (typeof opts.onStatus === "function") {
        opts.onStatus({ status: status, message: message, listening: listening });
      }
    }

    function setLanguage(nextLanguage) {
      language = normalizeLanguageCode(nextLanguage);
      if (recognition) {
        recognition.lang = getSpeechLocale(language);
      }
      return getSpeechLocale(language);
    }

    function start() {
      const RecognitionCtor = getSpeechRecognitionConstructor(targetWindow);
      if (!RecognitionCtor) {
        const msg =
          "Web Speech API (SpeechRecognition / webkitSpeechRecognition) is not supported in this browser.";
        if (typeof opts.onError === "function") {
          opts.onError({ code: "unsupported", message: msg });
        }
        emitStatus("unsupported", msg);
        return false;
      }

      if (listening) {
        return false;
      }

      sessionFinalParts = [];
      recognition = new RecognitionCtor();
      recognition.lang = getSpeechLocale(language);
      recognition.continuous = Boolean(opts.continuous);
      recognition.interimResults = opts.interimResults !== false;
      recognition.maxAlternatives = 1;

      recognition.onstart = function () {
        listening = true;
        emitStatus("listening", "Listening (" + recognition.lang + ")...");
      };

      recognition.onresult = function (event) {
        const previousFinalCount = sessionFinalParts.length;
        const newFinalParts = [];
        const interimParts = [];
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const transcript = result && result[0] ? result[0].transcript : "";
          if (!transcript) {
            continue;
          }
          if (result.isFinal) {
            sessionFinalParts.push(transcript);
            newFinalParts.push(transcript);
          } else {
            interimParts.push(transcript);
          }
        }

        const interimText = cleanText(interimParts.join(" "));
        if (typeof opts.onInterim === "function") {
          opts.onInterim(interimText);
        }

        if (sessionFinalParts.length > previousFinalCount) {
          const finalText = cleanText(sessionFinalParts.join(" "));
          const chunkText = cleanText(newFinalParts.join(" "));
          if (finalText && typeof opts.onFinalTranscript === "function") {
            opts.onFinalTranscript({
              transcript: finalText,
              chunk: chunkText,
              language: language,
              speechLocale: getSpeechLocale(language),
            });
          }
        }
      };

      recognition.onerror = function (event) {
        const code = event && event.error ? event.error : "unknown";
        const message = formatSpeechError(code);
        listening = false;
        if (typeof opts.onError === "function") {
          opts.onError({ code: code, message: message });
        }
        emitStatus("error", message);
      };

      recognition.onend = function () {
        listening = false;
        if (typeof opts.onInterim === "function") {
          opts.onInterim("");
        }
        emitStatus("idle", "Ready");
      };

      try {
        recognition.start();
        return true;
      } catch (err) {
        listening = false;
        const message =
          "Could not start microphone listening: " +
          (err && err.message ? err.message : String(err));
        if (typeof opts.onError === "function") {
          opts.onError({ code: "start-failed", message: message });
        }
        emitStatus("error", message);
        return false;
      }
    }

    function stop() {
      if (recognition && listening) {
        try {
          recognition.stop();
        } catch (_err) {
          listening = false;
          emitStatus("idle", "Ready");
        }
      }
    }

    return {
      isSupported: function () {
        return isSpeechRecognitionSupported(targetWindow);
      },
      isListening: function () {
        return listening;
      },
      getLocale: function () {
        return getSpeechLocale(language);
      },
      setLanguage: setLanguage,
      start: start,
      stop: stop,
    };
  }

  return {
    SUPPORTED_SPEECH_LANGUAGES: SUPPORTED_SPEECH_LANGUAGES,
    cleanText: cleanText,
    normalizeLanguageCode: normalizeLanguageCode,
    getSpeechLocale: getSpeechLocale,
    getSupportedSpeechLanguages: getSupportedSpeechLanguages,
    getSpeechRecognitionConstructor: getSpeechRecognitionConstructor,
    isSpeechRecognitionSupported: isSpeechRecognitionSupported,
    formatSpeechError: formatSpeechError,
    createEnquiryReviewState: createEnquiryReviewState,
    createBrowserSpeechController: createBrowserSpeechController,
  };
});
