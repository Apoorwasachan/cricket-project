import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Mic, MicOff, ShieldAlert, Sparkles, Volume2, VolumeX } from "lucide-react";
import { apiRequest } from "../api/client.js";

const QUICK_QUESTIONS = [
  "Who is the top scorer?",
  "Who is the top wicket-taker?",
  "What is the current score?",
  "How many fours and sixes?",
  "How many extras?",
  "What happened in the last over?",
];

function isRefusalAnswer(answer) {
  return /can only answer questions supported by the recorded match data/i.test(answer || "");
}

export default function AskTab({ matchId, pendingQuestion, onClearPendingQuestion }) {
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const recognitionRef = useRef(null);

  const speechSupported =
    typeof window !== "undefined" &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const speakText = (text) => {
    if (!speakReplies || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.05;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore speech synthesis failures
    }
  };

  const askQuestion = async (rawQuestion) => {
    const q = rawQuestion.trim();
    if (q.length < 2) return;

    setError("");
    setLoading(true);
    try {
      const data = await apiRequest(`/api/matches/${matchId}/ask`, {
        method: "POST",
        body: { question: q },
      });
      setHistory((prev) => [
        {
          id: Date.now(),
          question: q,
          answer: data.answer,
          refusal: isRefusalAnswer(data.answer),
        },
        ...prev,
      ]);
      speakText(data.answer);
      setQuestion("");
    } catch (err) {
      setError(err.message || "Could not fetch answer");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop?.();
    };
  }, []);

  const toggleVoiceInput = () => {
    if (!speechSupported) {
      setError("Voice input is not supported in this browser.");
      return;
    }

    if (listening) {
      recognitionRef.current?.stop?.();
      setListening(false);
      return;
    }

    setError("");
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript.trim()) {
        setQuestion(transcript.trim());
        askQuestion(transcript.trim());
      }
    };
    recognition.onerror = () => {
      setListening(false);
      setError("Could not capture voice input. Check microphone permissions.");
    };
    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  useEffect(() => {
    if (pendingQuestion) {
      askQuestion(pendingQuestion);
      onClearPendingQuestion?.();
    }
  }, [pendingQuestion]);

  const handleSubmit = (e) => {
    e.preventDefault();
    askQuestion(question);
  };

  return (
    <section className="panel" aria-label="Ask the match AI">
      <div className="card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <h2 className="card-title" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Sparkles size={17} style={{ color: "var(--brand)" }} />
            Ask the Match AI
          </h2>
          <span className="eyebrow" style={{ color: "var(--brand)" }}>From match data</span>
        </div>

        <p className="muted">
          Answers come strictly from this match&apos;s stored ball-by-ball data. If the data can&apos;t answer, it says so.
        </p>

        <form onSubmit={handleSubmit} className="ask-row">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={listening ? "Listening..." : "Ask about batters, bowlers, overs, run rate..."}
            aria-label="Ask a question about the match"
            maxLength={300}
          />
          {speechSupported && (
            <button
              type="button"
              className="btn-soft"
              onClick={toggleVoiceInput}
              disabled={loading}
              aria-label={listening ? "Stop voice input" : "Ask by voice"}
              title={listening ? "Stop listening" : "Ask by voice"}
            >
              {listening ? <MicOff size={15} /> : <Mic size={15} />}
              <span className="hide-xs">{listening ? "Stop" : "Voice"}</span>
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSpeakReplies((prev) => !prev)}
            aria-label={speakReplies ? "Mute voice answers" : "Read answers aloud"}
            title={speakReplies ? "Voice reply on" : "Voice reply off"}
          >
            {speakReplies ? <Volume2 size={15} /> : <VolumeX size={15} />}
          </button>
          <button
            type="submit"
            className="btn-brand"
            disabled={loading || question.trim().length < 2}
          >
            <Sparkles size={15} />
            <span>{loading ? "..." : "Ask"}</span>
          </button>
        </form>

        <div>
          <p className="eyebrow" style={{ marginBottom: 8 }}>Suggested questions</p>
          <div className="chip-row" aria-label="Suggested questions">
            {QUICK_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                className="chip"
                disabled={loading}
                onClick={() => askQuestion(q)}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={15} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}
      </div>

      {loading && (
        <div className="qa-card">
          <span className="muted">Checking stored match records...</span>
        </div>
      )}

      {history.length === 0 && !loading ? (
        <div className="empty-state-card">
          <div className="empty-icon-wrap">
            <Sparkles size={20} />
          </div>
          <p className="empty-title">No questions asked yet</p>
          <p className="muted">
            Try clicking any suggested question above, or ask about the weather to verify our refusal guardrail.
          </p>
        </div>
      ) : (
        <div className="panel">
          {history.map((item) => (
            <article key={item.id} className={`qa-card ${item.refusal ? "refusal" : ""}`}>
              <div className="qa-top-row">
                <p className="qa-question-echo">{item.question}</p>
                <span className={`qa-badge ${item.refusal ? "refused" : "verified"}`}>
                  {item.refusal ? (
                    <>
                      <ShieldAlert size={12} /> Refused
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={12} /> Verified
                    </>
                  )}
                </span>
              </div>
              <p className="qa-answer">{item.answer}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
