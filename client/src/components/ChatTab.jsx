import { useEffect, useRef, useState } from "react";
import { AlertCircle, Clock, MessageSquare, Send } from "lucide-react";
import { apiRequest } from "../api/client.js";
import { getInitials } from "../utils/matchStats.js";

export default function ChatTab({ matchId, messages, loading, user, onOpenAuth }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [errorState, setErrorState] = useState(null);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;

    setErrorState(null);
    setSending(true);
    try {
      await apiRequest(`/api/matches/${matchId}/chat`, {
        method: "POST",
        auth: true,
        body: { text: trimmed },
      });
      setText("");
    } catch (err) {
      if (err.status === 429) {
        setErrorState({
          type: "429",
          message: "Slow down: max 5 messages per 10 seconds (429).",
        });
      } else if (err.status === 422) {
        setErrorState({
          type: "422",
          message: "Message blocked by moderation policy (422).",
        });
      } else {
        setErrorState({
          type: "other",
          message: err.message || "Could not send message.",
        });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="panel" aria-label="Realtime fan chat">
      <div className="section-header">
        <h2>
          <MessageSquare size={17} style={{ color: "var(--brand)" }} />
          Fan Chat
        </h2>
        <span className="section-meta tabular">{messages.length} messages</span>
      </div>

      <div className="chat-shell">
        <div className="chat-scroll">
          {loading && messages.length === 0 ? (
            <div className="skeleton-lines">
              <div className="skeleton sk-line" />
              <div className="skeleton sk-short" />
            </div>
          ) : messages.length === 0 ? (
            <div className="empty-state-card" style={{ border: "none", padding: "36px 12px" }}>
              <div className="empty-icon-wrap">
                <MessageSquare size={20} />
              </div>
              <p className="empty-title">Start the conversation</p>
              <p className="muted">Share reactions in real time with other fans watching.</p>
            </div>
          ) : (
            messages.map((msg) => {
              const isOwn = user && msg.userId === user.id;
              const time = new Date(msg.createdAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
              });
              return (
                <article key={msg.id} className={`chat-row ${isOwn ? "own" : ""}`}>
                  <span className={`avatar-circle ${isOwn ? "sm" : ""}`} aria-hidden="true">
                    {getInitials(msg.userName)}
                  </span>
                  <div className="chat-bubble">
                    <div className="chat-head">
                      <span className="chat-author">{isOwn ? "You" : msg.userName}</span>
                      <span className="chat-time tabular">{time}</span>
                    </div>
                    <p className="chat-text">{msg.text}</p>
                  </div>
                </article>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        <div className="chat-footer">
          {errorState?.type === "429" && (
            <div className="alert alert-amber" role="alert">
              <Clock size={15} style={{ flexShrink: 0 }} />
              <span>{errorState.message}</span>
            </div>
          )}

          {(errorState?.type === "422" || errorState?.type === "other") && (
            <div className="alert alert-error" role="alert">
              <AlertCircle size={15} style={{ flexShrink: 0 }} />
              <span>{errorState.message}</span>
            </div>
          )}

          <form onSubmit={handleSend} className="chat-composer">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={user ? "Write a message..." : "Log in to join fan chat..."}
              maxLength={300}
              aria-label="Chat message"
            />
            <button
              type="submit"
              className="btn-brand"
              disabled={sending || (user && text.trim().length === 0)}
            >
              <Send size={15} />
              <span className="hide-xs">{sending ? "..." : "Send"}</span>
            </button>
          </form>

          <div className="chat-meta-hint">
            <span>Max 5 msgs / 10s • AI moderated</span>
            <span className="tabular">{text.length}/300</span>
          </div>
        </div>
      </div>
    </section>
  );
}
