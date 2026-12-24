function computeMatchPerformers(balls, currentInnings) {
  const scope = balls.filter((b) => b.innings === currentInnings);
  if (scope.length === 0) {
    return { topBatter: null, topBowler: null };
  }

  const batters = new Map();
  const bowlers = new Map();

  for (const b of scope) {
    if (!batters.has(b.batter)) {
      batters.set(b.batter, { name: b.batter, runs: 0, balls: 0, out: false });
    }
    const bat = batters.get(b.batter);
    bat.runs += b.runs || 0;
    if (b.extraType !== "wide") bat.balls += 1;
    if (b.isWicket) bat.out = true;

    if (!bowlers.has(b.bowler)) {
      bowlers.set(b.bowler, { name: b.bowler, wickets: 0, runs: 0, legalBalls: 0 });
    }
    const bowl = bowlers.get(b.bowler);
    bowl.runs +=
      (b.runs || 0) +
      (b.extraType === "wide" || b.extraType === "noball" ? b.extraRuns || 0 : 0);
    if (b.isLegal) bowl.legalBalls += 1;
    if (b.isWicket) bowl.wickets += 1;
  }

  const bestBat = [...batters.values()].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const bestBowl = [...bowlers.values()].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];

  const shortName = (n) => (n ? n.split(" ").slice(-1)[0] : "");
  const fmtOvers = (lb) => `${Math.floor(lb / 6)}.${lb % 6}`;

  return {
    topBatter: bestBat
      ? `${shortName(bestBat.name)} ${bestBat.runs}${bestBat.out ? "" : "*"} (${bestBat.balls})`
      : null,
    topBowler: bestBowl
      ? `${shortName(bestBowl.name)} ${bestBowl.wickets}/${bestBowl.runs} (${fmtOvers(bestBowl.legalBalls)})`
      : null,
  };
}

function getMiniBadge(ball) {
  if (ball.isWicket) return { label: "W", cls: "badge-wicket" };
  if (ball.extraType === "wide") return { label: "WD", cls: "badge-extra" };
  if (ball.extraType === "noball") return { label: "NB", cls: "badge-extra" };
  if (ball.extraType === "bye") return { label: `${ball.extraRuns}B`, cls: "badge-extra" };
  if (ball.extraType === "legbye") return { label: `${ball.extraRuns}L`, cls: "badge-extra" };
  if (ball.runs === 6) return { label: "6", cls: "badge-six" };
  if (ball.runs === 4) return { label: "4", cls: "badge-four" };
  if (ball.runs === 0) return { label: "•", cls: "badge-dot" };
  return { label: String(ball.runs), cls: "badge-run" };
}

export default function ScoreboardCard({ match, balls = [], loading, latestSeq }) {
  if (loading && !match) {
    return (
      <section className="scoreboard-card" aria-label="Loading scoreboard">
        <div className="scoreboard-main-row">
          <div className="skeleton sk-lg" />
          <div className="skeleton sk-sm" />
        </div>
        <div className="progress-track" />
        <div style={{ marginTop: 12 }}>
          <div className="skeleton sk-md" />
        </div>
      </section>
    );
  }

  if (!match) {
    return (
      <section className="scoreboard-card" aria-label="Scoreboard unavailable">
        <p className="muted">No match selected.</p>
      </section>
    );
  }

  const sb = match.scoreboard || { runs: 0, wickets: 0, legalBalls: 0, overs: "0.0", runRate: "0.00" };
  const maxBalls = (match.oversLimit || 20) * 6;
  const progressPct = Math.min(100, Math.max(0, (sb.legalBalls / maxBalls) * 100));
  const recentBalls = [...balls].slice(0, 6).reverse();
  const { topBatter, topBowler } = computeMatchPerformers(balls, match.currentInnings);

  return (
    <section className="scoreboard-card" aria-label="Live scoreboard" aria-live="polite">
      <div className="scoreboard-top-meta">
        <span className="match-badge">
          {match.title} • Innings {match.currentInnings}
        </span>
        <span className="seq-chip tabular">Seq #{latestSeq}</span>
      </div>

      <div className="scoreboard-main-row">
        <div className="score-left">
          <span className="batting-pill">{match.battingTeam}</span>
          <span className="score-figure tabular">
            {sb.runs}/{sb.wickets}
          </span>
        </div>

        <div className="score-right tabular">
          <div className="score-stat-box">
            <span className="score-stat-label">OVERS</span>
            <span className="score-stat-value">
              {sb.overs}
              <span className="muted" style={{ fontWeight: 600 }}>/{match.oversLimit}</span>
            </span>
          </div>
          <div className="score-stat-box">
            <span className="score-stat-label">CRR</span>
            <span className="score-stat-value">{sb.runRate}</span>
          </div>
        </div>
      </div>

      <div className="progress-track" aria-hidden="true">
        <div className="progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      {recentBalls.length > 0 && (
        <div className="this-over-row">
          <span className="this-over-label">Recent</span>
          <div className="mini-balls" aria-label="Recent deliveries">
            {recentBalls.map((b) => {
              const badge = getMiniBadge(b);
              return (
                <span key={b.seq} className={`mini-ball tabular ${badge.cls}`}>
                  {badge.label}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {(topBatter || topBowler) && (
        <div className="performers-grid">
          <div className="performer-item">
            <span className="performer-label">Top Batter</span>
            <span className="performer-value tabular">{topBatter || "—"}</span>
          </div>
          <div className="performer-item">
            <span className="performer-label">Top Bowler</span>
            <span className="performer-value tabular">{topBowler || "—"}</span>
          </div>
        </div>
      )}
    </section>
  );
}
