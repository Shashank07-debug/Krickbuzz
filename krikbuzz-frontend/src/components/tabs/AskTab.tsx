import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CircleNotch,
  Microphone,
  MicrophoneSlash,
  SpeakerHigh,
  Stop,
} from '@phosphor-icons/react';
import { ApiError, postAskQuestion } from '../../lib/api';

interface AskTabProps {
  matchId: string;
}

type VoiceAskState = 'ready' | 'listening' | 'thinking' | 'answer' | 'error';

const MAX_QUESTION_LEN = 200;

// Strictly limited to intents supported by AskController.java
const SUGGESTIONS = [
  'What is the score?',
  'Current run rate?',
  'Top scorer?',
  'How many fours?',
  'How many sixes?',
  'Most wickets?',
  'How many extras?',
  'Last ball?',
  'Last over?',
] as const;

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultEventLike {
  resultIndex?: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function voiceErrorMessage(code: string | undefined): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission denied. Allow mic access in your browser settings to ask by voice.';
    case 'no-speech':
      return 'No speech detected. Tap the mic and try again.';
    case 'network':
      return 'Network error while listening. Check your connection and try again.';
    case 'audio-capture':
      return 'No microphone found on this device.';
    default:
      return 'Could not hear that clearly. Tap the mic or type your question.';
  }
}

const STATE_LABELS: Record<VoiceAskState, string> = {
  ready: 'Ready',
  listening: 'Listening',
  thinking: 'Thinking',
  answer: 'Answer',
  error: 'Error',
};

export function AskTab({ matchId }: AskTabProps) {
  const [question, setQuestion] = useState('');
  const [interimText, setInterimText] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [askedQuestion, setAskedQuestion] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const sentFinalRef = useRef(false);
  const speechErrorRef = useRef(false);
  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);

  const speechSupported = getSpeechRecognitionCtor() !== null;
  const ttsSupported =
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis?.speak === 'function';

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && typeof window.speechSynthesis?.cancel === 'function') {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  const stopRecognition = () => {
    const rec = recognitionRef.current;
    if (!rec) return;
    recognitionRef.current = null;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    try {
      rec.stop();
    } catch {
      // already stopped
    }
  };

  useEffect(() => {
    mountedRef.current = true;

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        stopSpeech();
        if (recognitionRef.current) {
          stopRecognition();
          setListening(false);
          setInterimText('');
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      mountedRef.current = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      stopRecognition();
      stopSpeech();
    };
  }, []);

  const submitQuestion = async (raw: string) => {
    if (inFlightRef.current) return;
    const trimmed = raw.trim().slice(0, MAX_QUESTION_LEN);
    if (!trimmed) {
      setError('Enter a question or tap the mic to speak.');
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setAskedQuestion(trimmed);
      setError('You are offline. Reconnect to ask the match assistant.');
      return;
    }

    inFlightRef.current = true;
    setQuestion(trimmed);
    setInterimText('');
    setAskedQuestion(trimmed);
    setError(null);
    setLoading(true);
    stopSpeech();

    try {
      const res = await postAskQuestion(matchId, trimmed);
      if (!mountedRef.current) return;
      setAnswer(res.answer);
    } catch (err) {
      if (!mountedRef.current) return;
      if (err instanceof ApiError && err.status === 429) {
        setError(
          `Rate limit reached (10 questions/min). Try again in ${err.retryAfterSeconds ?? 60} seconds.`
        );
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Network error. Could not reach the match assistant.');
      }
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitQuestion(question);
  };

  const toggleVoice = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    if (listening) {
      stopRecognition();
      setListening(false);
      setInterimText('');
      return;
    }

    // Stop any read-aloud before starting the microphone
    stopSpeech();
    setError(null);
    setInterimText('');
    sentFinalRef.current = false;
    speechErrorRef.current = false;

    try {
      const rec = new Ctor();
      rec.lang = 'en-IN';
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        if (!mountedRef.current || sentFinalRef.current) return;

        let interim = '';
        let finalText = '';
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res?.[0]?.transcript ?? '';
          if (res?.isFinal) {
            finalText += text;
          } else {
            interim += text;
          }
        }

        const clampedInterim = interim.trim().slice(0, MAX_QUESTION_LEN);
        if (clampedInterim) {
          setInterimText(clampedInterim);
        }

        const trimmedFinal = finalText.trim().slice(0, MAX_QUESTION_LEN);
        if (trimmedFinal) {
          sentFinalRef.current = true;
          stopRecognition();
          setListening(false);
          setInterimText('');
          void submitQuestion(trimmedFinal);
        }
      };

      rec.onerror = (event) => {
        speechErrorRef.current = true;
        stopRecognition();
        if (!mountedRef.current) return;
        setListening(false);
        setInterimText('');
        setError(voiceErrorMessage(event.error));
      };

      rec.onend = () => {
        recognitionRef.current = null;
        if (!mountedRef.current) return;
        setListening(false);
        setInterimText('');
        if (!sentFinalRef.current && !speechErrorRef.current) {
          setError('No speech detected. Tap the mic and try again.');
        }
      };

      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setInterimText('');
      setError('Could not start voice input. Try typing your question.');
    }
  };

  const toggleReadAloud = () => {
    if (!ttsSupported || !answer) return;
    if (speaking) {
      stopSpeech();
      return;
    }
    const utter = new SpeechSynthesisUtterance(answer);
    utter.lang = 'en-IN';
    utter.onend = () => {
      if (mountedRef.current) setSpeaking(false);
    };
    utter.onerror = () => {
      if (mountedRef.current) setSpeaking(false);
    };
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const viewState: VoiceAskState = listening
    ? 'listening'
    : loading
      ? 'thinking'
      : error
        ? 'error'
        : answer
          ? 'answer'
          : 'ready';

  return (
    <div className="mx-auto flex w-full max-w-[768px] flex-col gap-4 px-4 pt-4 pb-28">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-[32px] leading-none font-black text-chalk uppercase">
            Ask the match
          </h2>
          <p className="mt-1 text-[13px] text-muted">
            Answers come strictly from the current innings data. No login required.
          </p>
        </div>
        <span
          data-voice-state={viewState}
          className={[
            'shrink-0 rounded-sm border px-2 py-1 font-mono text-[10px] font-semibold uppercase',
            viewState === 'listening'
              ? 'border-wicket bg-wicket/15 text-wicket'
              : viewState === 'thinking'
                ? 'border-info bg-info/15 text-info'
                : viewState === 'error'
                  ? 'border-wicket/60 bg-pitch text-wicket'
                  : viewState === 'answer'
                    ? 'border-signal/60 bg-signal/15 text-signal'
                    : 'border-line bg-surface text-muted',
          ].join(' ')}
        >
          {STATE_LABELS[viewState]}
        </span>
      </div>

      {/* Suggestion chips */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Suggested questions">
        {SUGGESTIONS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={loading}
            onClick={() => void submitQuestion(chip)}
            className="pressable min-h-[44px] rounded-sm border border-line-strong bg-surface px-3 font-mono text-[11px] font-medium text-chalk hover:border-signal disabled:opacity-50"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Input form with optional voice input */}
      <form onSubmit={handleFormSubmit} className="flex flex-col gap-2 border border-line bg-surface p-3" noValidate>
        <div className="flex items-center gap-2">
          <label htmlFor="ask-input" className="sr-only">
            Ask a question about this innings
          </label>
          <input
            id="ask-input"
            type="text"
            maxLength={MAX_QUESTION_LEN}
            value={listening && interimText ? interimText : question}
            onChange={(e) => {
              setInterimText('');
              setQuestion(e.target.value);
            }}
            placeholder={listening ? 'Listening...' : 'Ask about score, overs, or players'}
            className="min-h-[44px] min-w-0 flex-1 rounded-sm border border-line-strong bg-pitch px-3 text-[16px] text-chalk placeholder:text-muted/60"
          />
          {speechSupported && (
            <button
              type="button"
              onClick={toggleVoice}
              aria-pressed={listening}
              aria-label={listening ? 'Stop voice input' : 'Ask with voice'}
              className={[
                'pressable inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-sm border',
                listening
                  ? 'border-wicket bg-wicket/20 text-wicket'
                  : 'border-line-strong bg-pitch text-chalk',
              ].join(' ')}
            >
              {listening ? (
                <MicrophoneSlash size={18} weight="bold" aria-hidden="true" />
              ) : (
                <Microphone size={18} weight="bold" aria-hidden="true" />
              )}
            </button>
          )}
          <button
            type="submit"
            disabled={loading || question.trim().length === 0}
            className="pressable inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-sm bg-signal px-4 font-mono text-[12px] font-bold tracking-wider text-pitch uppercase disabled:opacity-50"
          >
            {loading ? (
              <CircleNotch size={16} weight="bold" className="animate-spin" aria-hidden="true" />
            ) : (
              'Ask'
            )}
          </button>
        </div>

        {listening && (
          <p role="status" aria-live="polite" className="font-mono text-[11px] text-info">
            {interimText ? `Heard: ${interimText}` : 'Listening (en-IN). Tap mic again to stop'}
          </p>
        )}

        {speechSupported && (
          <p className="font-mono text-[10px] text-muted">
            Voice uses your browser&apos;s speech service, which may send audio online.
          </p>
        )}
      </form>

      {error && (
        <p role="alert" className="text-[13px] font-medium text-wicket">
          {error}
        </p>
      )}

      {/* Answer card — rendered strictly as plain text */}
      {(loading || answer) && (
        <section
          aria-live="polite"
          aria-label="Assistant answer"
          className="border border-signal/50 bg-surface p-4"
        >
          {askedQuestion && (
            <p className="font-mono text-[11px] wrap-anywhere text-muted">{askedQuestion}</p>
          )}
          {loading ? (
            <p className="mt-2 inline-flex items-center gap-2 text-[14px] text-muted">
              <CircleNotch size={15} weight="bold" className="animate-spin text-signal" aria-hidden="true" />
              Checking innings data
            </p>
          ) : (
            <>
              <p className="mt-2 text-[16px] leading-relaxed font-medium wrap-anywhere text-chalk">
                {answer}
              </p>
              {ttsSupported && answer && (
                <button
                  type="button"
                  onClick={toggleReadAloud}
                  className="pressable mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border border-line-strong bg-pitch px-3 font-mono text-[11px] font-semibold text-chalk"
                >
                  {speaking ? (
                    <>
                      <Stop size={13} weight="fill" className="text-wicket" aria-hidden="true" />
                      Stop reading
                    </>
                  ) : (
                    <>
                      <SpeakerHigh size={13} weight="bold" className="text-signal" aria-hidden="true" />
                      Read aloud
                    </>
                  )}
                </button>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
