import { useState } from "react";
import { ArrowUpRight, ChevronRight, Lock, Sparkles, Target, Trophy, Zap } from "lucide-react";
import { apiRequest } from "../api/client.js";
import MatchHeroBanner from "./MatchHeroBanner.jsx";
import { getBallBadge, shortPlayerName } from "../utils/matchStats.js";

const QUICK_ASK = [
  "Who is the top scorer?",
  "How many fours and sixes?",
  "What happened in the last over?",
];

export default function HomeView({
  match,
  summary,
  balls = [],
  leaderboard = [],
  connectionState,
  user,
  onNavigate,
  onQuickAsk,
  onOpenAuth,
}) {
  const { active, topScorer, bestBowler, latestBall, currentOverNum } = summary;
  const nextOver = Math.min(match?.oversLimit ?? 20, currentOverNum + (active.legalBalls === 0 ? 0 : 1));
  const [quickPick, setQuickPick] = useState("6-10");
  const [pickMsg, setPickMsg] = useState("");
  const [picking, setPicking] = useState(false);

  const handleQuickPredict = async (bucket) => {
    setQuickPick(bucket);
    if (!user) {
      onOpenAuth();
      return;
    }
    setPicking(true);
    setPickMsg("");
    try {
      await apiRequest(`/api/matches/${match.id}/predictions`, {
        method: "POST",
        auth: true,
        body: { innings: match.currentInnings, over: nextOver, bucket },
      });
      setPickMsg(`Locked Over ${nextOver}: ${bucket}`);
    } catch (err) {
      setPickMsg(err.message || "Already locked");
    } finally {
      setPicking(false);
    }
  };

  return (
    <div className="panel" style={{ gap: 16 }}>
      {/* Live Face-Off Hero Banner */}
      <MatchHeroBanner
        match={match}
        summary={summary}
        connectionState={connectionState}
        showCreases={false}
      />

      {/* 4-Column Interactive Bento Strip */}
      <section className="bento-grid-4" aria-label="Match highlights">
        <button
          type="button"
          className="bento-card clickable"
          onClick={() => onNavigate("scorecard")}
        >
          <div className="bento-head">
            <span className="eyebrow">Top Batter</span>
            <ArrowUpRight size={15} style={{ color: "var(--muted)" }} />
          </div>
          <div className="bento-big tabular">
            {topScorer ? `${topScorer.runs}${topScorer.isOut ? "" : "*"}` : "—"}
          </div>
          <div>
            <p className="bento-title">{topScorer ? topScorer.name : "Waiting for balls"}</p>
            <p className="muted tabular">
              {topScorer ? `${topScorer.balls}b • ${topScorer.fours}×4 • ${topScorer.sixes}×6` : "Innings summary"}
            </p>
          </div>
        </button>

        <button
          type="button"
          className="bento-card clickable"
          onClick={() => onNavigate("scorecard")}
        >
          <div className="bento-head">
            <span className="eyebrow">Top Bowler</span>
            <ArrowUpRight size={15} style={{ color: "var(--muted)" }} />
          </div>
          <div className="bento-big tabular">
            {bestBowler ? `${bestBowler.wickets}/${bestBowler.runs}` : "—"}
          </div>
          <div>
            <p className="bento-title">{bestBowler ? bestBowler.name : "Waiting for balls"}</p>
            <p className="muted tabular">
              {bestBowler ? `${bestBowler.overs} ov • econ ${bestBowler.econ}` : "Bowling figures"}
            </p>
          </div>
        </button>

        <button
          type="button"
          className="bento-card clickable"
          onClick={() => onNavigate("centre")}
        >
          <div className="bento-head">
            <span className="eyebrow" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Zap size={12} style={{ color: "var(--accent)" }} /> Latest Ball AI
            </span>
            <ArrowUpRight size={15} style={{ color: "var(--muted)" }} />
          </div>
          <p className="bento-quote">
            {latestBall?.commentary || "Live ball-by-ball commentary appears right here."}
          </p>
          <p className="muted tabular">
            {latestBall ? `Over ${latestBall.over - 1}.${latestBall.ballInOver} • Seq #${latestBall.seq}` : "Ready"}
          </p>
        </button>

        <div className="bento-card">
          <div className="bento-head">
            <span className="eyebrow" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Target size={12} style={{ color: "var(--brand)" }} /> Call Over {nextOver}
            </span>
            <Lock size={13} style={{ color: "var(--muted)" }} />
          </div>
          <div className="bucket-grid">
            {["0-5", "6-10", "11+"].map((b) => (
              <button
                key={b}
                type="button"
                className={`bucket-btn ${quickPick === b ? "selected" : ""}`}
                style={{ minHeight: 46, padding: "4px 2px" }}
                disabled={picking || !match}
                onClick={() => handleQuickPredict(b)}
              >
                <span className="bucket-range tabular" style={{ fontSize: "0.86rem" }}>{b}</span>
              </button>
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="muted" style={{ fontSize: "0.74rem", fontWeight: 600, color: pickMsg ? "var(--green)" : "var(--muted)" }}>
              {pickMsg || (user ? "Tap to lock pick" : "Sign in to play")}
            </span>
            <button type="button" className="btn-link-brand" onClick={() => onNavigate("predict")} style={{ fontSize: "0.74rem" }}>
              More <ChevronRight size={12} />
            </button>
          </div>
        </div>
      </section>

      {/* Bottom 2-Column Bento: Recent Deliveries + Ask & Leaderboard */}
      <section className="bento-grid-2">
        <div className="card">
          <div className="section-header">
            <h2>Recent Deliveries</h2>
            <button type="button" className="btn-link-brand" onClick={() => onNavigate("centre")}>
              Full feed <ChevronRight size={14} />
            </button>
          </div>

          {balls.length === 0 ? (
            <p className="muted">No balls recorded yet. Enable AUTO_SIMULATE_DEMO=true or simulate as admin.</p>
          ) : (
            <div className="ball-list">
              {balls.slice(0, 5).map((ball) => {
                const badge = getBallBadge(ball);
                return (
                  <div
                    key={ball.seq}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 11,
                      paddingBottom: 9,
                      borderBottom: "1px solid var(--divider)",
                    }}
                  >
                    <span className="over-label tabular" style={{ minWidth: 34 }}>
                      {ball.over - 1}.{ball.ballInOver}
                    </span>
                    <span className={`ball-circle tabular ${badge.cls}`}>{badge.label}</span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <p style={{ margin: 0, fontSize: "0.86rem", fontWeight: 700 }}>
                        {shortPlayerName(ball.bowler)} to {shortPlayerName(ball.batter)} • {badge.text}
                      </p>
                      <p className="muted" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {ball.commentary || "Generating commentary..."}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="panel" style={{ gap: 14 }}>
          <div className="card">
            <div className="section-header">
              <h2>
                <Sparkles size={16} style={{ color: "var(--brand)" }} /> Ask Match AI
              </h2>
              <button type="button" className="btn-link-brand" onClick={() => onNavigate("ask")}>
                Open <ChevronRight size={14} />
              </button>
            </div>
            <p className="muted">Verified answers straight from stored balls.</p>
            <div className="chip-row">
              {QUICK_ASK.map((q) => (
                <button key={q} type="button" className="chip" onClick={() => onQuickAsk(q)}>
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="section-header">
              <h2>
                <Trophy size={16} style={{ color: "var(--accent)" }} /> Top Fans
              </h2>
              <button type="button" className="btn-link-brand" onClick={() => onNavigate("board")}>
                All <ChevronRight size={14} />
              </button>
            </div>
            {leaderboard.length === 0 ? (
              <p className="muted">Predictions score automatically after each over.</p>
            ) : (
              <div className="mini-feed-list">
                {leaderboard.slice(0, 3).map((r) => (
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
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
