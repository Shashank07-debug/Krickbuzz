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

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: { [index: number]: { [index: number]: { transcript: string } } } }) => void) | null;
  onerror: (() => void) | null;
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

export function AskTab({ matchId }: AskTabProps) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [askedQuestion, setAskedQuestion] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const speechSupported = getSpeechRecognitionCtor() !== null;
  const ttsSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const submitQuestion = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (trimmed.length > 200) {
      setError('Question must be 200 characters or fewer.');
      return;
    }

    setQuestion(trimmed);
    setAskedQuestion(trimmed);
    setError(null);
    setLoading(true);
    if (ttsSupported) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }

    try {
      const res = await postAskQuestion(matchId, trimmed);
      setAnswer(res.answer);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setError(
          `Rate limit reached (10 questions/min). Try again in ${err.retryAfterSeconds ?? 60} seconds.`
        );
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Could not reach the match assistant. Try again.');
      }
    } finally {
      setLoading(false);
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
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript ?? '';
        setListening(false);
        if (transcript.trim()) {
          void submitQuestion(transcript);
        }
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const toggleReadAloud = () => {
    if (!ttsSupported || !answer) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const utter = new SpeechSynthesisUtterance(answer);
    utter.lang = 'en-IN';
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  return (
    <div className="mx-auto flex w-full max-w-[768px] flex-col gap-4 px-4 pt-4 pb-28">
      <div>
        <h2 className="font-display text-[32px] leading-none font-black text-chalk uppercase">
          Ask the match
        </h2>
        <p className="mt-1 text-[13px] text-muted">
          Answers come strictly from the current innings data. No login required.
        </p>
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
      <form onSubmit={handleFormSubmit} className="flex items-center gap-2 border border-line bg-surface p-3" noValidate>
        <label htmlFor="ask-input" className="sr-only">
          Ask a question about this innings
        </label>
        <input
          id="ask-input"
          type="text"
          maxLength={200}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, overs, or players"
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
            <p className="font-mono text-[11px] text-muted">{askedQuestion}</p>
          )}
          {loading ? (
            <p className="mt-2 inline-flex items-center gap-2 text-[14px] text-muted">
              <CircleNotch size={15} weight="bold" className="animate-spin text-signal" aria-hidden="true" />
              Checking innings data...
            </p>
          ) : (
            <>
              <p className="mt-2 text-[16px] leading-relaxed font-medium text-chalk">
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
