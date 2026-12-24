import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, ShieldAlert, Sparkles } from "lucide-react";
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
      setQuestion("");
    } catch (err) {
      setError(err.message || "Could not fetch answer");
    } finally {
      setLoading(false);
    }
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
            placeholder="Ask about batters, bowlers, overs, run rate..."
            aria-label="Ask a question about the match"
            maxLength={300}
          />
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
