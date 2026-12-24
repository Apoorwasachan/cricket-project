import { useState } from "react";
import { ChevronRight, Lock, Sparkles, Target } from "lucide-react";
import { apiRequest } from "../api/client.js";

const BUCKETS = [
  { id: "0-5", hint: "Tight over" },
  { id: "6-10", hint: "Steady flow" },
  { id: "11+", hint: "Big over" },
];

export default function SidebarRail({
  activeView,
  match,
  user,
  chatMessages,
  leaderboard,
  onNavigate,
  onOpenAuth,
}) {
  const [miniTab, setMiniTab] = useState(activeView === "chat" ? "board" : "chat");
  const [selectedBucket, setSelectedBucket] = useState("6-10");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");

  const legalBalls = match?.scoreboard?.legalBalls ?? 0;
  const currentInnings = match?.currentInnings ?? 1;
  const currentOver = Math.floor(legalBalls / 6) + 1;
  const nextOver = Math.min(match?.oversLimit ?? 20, currentOver + (legalBalls === 0 ? 0 : 1));
  const ballsLeftInOver = Math.max(1, 6 - (legalBalls % 6));

  const effectiveMiniTab =
    activeView === "chat" && miniTab === "chat"
      ? "board"
      : activeView === "board" && miniTab === "board"
        ? "chat"
        : miniTab;

  const handleQuickPredict = async (bucket) => {
    setSelectedBucket(bucket);
    if (!user) {
      onOpenAuth();
      return;
    }
    setSubmitting(true);
    setFeedback("");
    try {
      await apiRequest(`/api/matches/${match.id}/predictions`, {
        method: "POST",
        auth: true,
        body: { innings: currentInnings, over: nextOver, bucket },
      });
      setFeedback(`Locked Over ${nextOver}: ${bucket}`);
    } catch (err) {
      setFeedback(err.message || "Could not lock prediction");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <aside className="workspace-sidebar" aria-label="Match sidebar">
      {activeView !== "predict" && match && (
        <div className="card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 800, fontSize: "0.9rem" }}>
              <Target size={15} style={{ color: "var(--brand)" }} />
              Predict Next Over
            </span>
            <span className="muted tabular" style={{ fontSize: "0.72rem", display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Lock size={11} /> {ballsLeftInOver} ball{ballsLeftInOver === 1 ? "" : "s"} left
            </span>
          </div>

          <p className="muted">
            How many runs in <strong>over {nextOver}</strong> of innings {currentInnings}?
          </p>

          <div className="bucket-grid">
            {BUCKETS.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`bucket-btn ${selectedBucket === b.id ? "selected" : ""}`}
                style={{ minHeight: 58, padding: "8px 4px" }}
                disabled={submitting}
                onClick={() => handleQuickPredict(b.id)}
              >
                <span className="bucket-range tabular" style={{ fontSize: "0.96rem" }}>{b.id}</span>
                <span className="bucket-hint" style={{ fontSize: "0.66rem" }}>{b.hint}</span>
              </button>
            ))}
          </div>

          {feedback && <p className="muted" style={{ fontWeight: 700, color: "var(--green)" }}>{feedback}</p>}

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "0.78rem" }}>
            <span className="muted">{user ? "Tap a range to lock" : "Sign in to save picks"}</span>
            <button
              type="button"
              className="btn-link-brand"
              style={{ fontSize: "0.78rem" }}
              onClick={() => (user ? onNavigate("predict") : onOpenAuth())}
            >
              {user ? "Full view" : "Sign in"} <ChevronRight size={13} />
            </button>
          </div>
        </div>
      )}

      {activeView !== "ask" && (
        <button
          type="button"
          className="card"
          style={{ textAlign: "left", cursor: "pointer", gap: 5 }}
          onClick={() => onNavigate("ask")}
        >
          <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 800, fontSize: "0.9rem" }}>
              <Sparkles size={15} style={{ color: "var(--brand)" }} />
              Ask the match
            </span>
            <ChevronRight size={15} style={{ color: "var(--muted)" }} />
          </span>
          <span className="muted">Scores, players, and overs — answered only from stored balls.</span>
        </button>
      )}

      <div className="card">
        <div className="side-tabs">
            {activeView !== "chat" && (
              <button
                type="button"
                className={`side-tab-btn ${effectiveMiniTab === "chat" ? "active" : ""}`}
                onClick={() => setMiniTab("chat")}
              >
                Fan Chat ({chatMessages.length})
              </button>
            )}
            {activeView !== "board" && (
              <button
                type="button"
                className={`side-tab-btn ${effectiveMiniTab === "board" ? "active" : ""}`}
                onClick={() => setMiniTab("board")}
              >
                Leaderboard ({leaderboard.length})
              </button>
            )}
          </div>

          {effectiveMiniTab === "chat" ? (
            <div className="mini-feed-list">
              {chatMessages.length === 0 ? (
                <p className="muted">No messages yet.</p>
              ) : (
                chatMessages.slice(-6).map((m) => (
                  <div key={m.id} className="mini-chat-row">
                    <strong>{m.userName}</strong>{" "}
                    <span className="muted" style={{ fontSize: "0.7rem" }}>
                      {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })}
                    </span>
                    <div>{m.text}</div>
                  </div>
                ))
              )}
              <button
                type="button"
                className="btn-link-brand"
                style={{ fontSize: "0.78rem", alignSelf: "flex-start" }}
                onClick={() => onNavigate("chat")}
              >
                Open Fan Chat <ChevronRight size={13} />
              </button>
            </div>
          ) : (
            <div className="mini-feed-list">
              {leaderboard.length === 0 ? (
                <p className="muted">No scored predictions yet.</p>
              ) : (
                leaderboard.slice(0, 5).map((r) => (
                  <div
                    key={r.userId}
                    className="mini-chat-row"
                    style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
                  >
                    <span>
                      <strong className="tabular">#{r.rank}</strong> {r.name}
                    </span>
                    <strong className="tabular" style={{ color: "var(--brand)" }}>{r.points} pts</strong>
                  </div>
                ))
              )}
              <button
                type="button"
                className="btn-link-brand"
                style={{ fontSize: "0.78rem", alignSelf: "flex-start" }}
                onClick={() => onNavigate("board")}
              >
                Full Leaderboard <ChevronRight size={13} />
              </button>
            </div>
          )}
        </div>
    </aside>
  );
}
