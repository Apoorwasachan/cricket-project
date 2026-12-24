import { Fragment, useEffect, useState } from "react";
import { Activity, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { getBallBadge, shortPlayerName } from "../utils/matchStats.js";

const BALLS_PER_PAGE = 12;

function getOverSummary(balls, cycle, innings, over) {
  const inOver = balls.filter(
    (b) => b.cycle === cycle && b.innings === innings && b.over === over
  );
  const runs = inOver.reduce((sum, b) => sum + (b.runs || 0) + (b.extraRuns || 0), 0);
  const wickets = inOver.filter((b) => b.isWicket).length;
  return { runs, wickets };
}

export default function LiveFeedTab({ balls, loading, summary, inningsSummary }) {
  const { active, lastOverSummary, topScorer } = summary || {};
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(balls.length / BALLS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * BALLS_PER_PAGE;
  const visibleBalls = balls.slice(startIndex, startIndex + BALLS_PER_PAGE);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const handlePageChange = (nextPage) => {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <section className="panel" aria-label="Ball by ball live feed">
      {inningsSummary && Array.isArray(inningsSummary.highlights) && (
        <div className="card" role="region" aria-label="AI Innings Summary">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
            <h3 className="card-title" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Sparkles size={15} style={{ color: "var(--brand)" }} />
              Innings {inningsSummary.innings} AI Summary ({inningsSummary.battingTeam} {inningsSummary.score})
            </h3>
            <span className="eyebrow" style={{ color: "var(--brand)" }}>3 Highlights</span>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6 }}>
            {inningsSummary.highlights.map((line, i) => (
              <li key={i} className="muted" style={{ color: "var(--text-primary)" }}>
                {line}
              </li>
            ))}
          </ul>
        </div>
      )}
      {summary && active && (
        <div className="stat-tiles tabular">
          <div className="stat-tile">
            <span className="stat-tile-label">Last Over</span>
            <span className="stat-tile-value">
              {lastOverSummary.runs} runs
            </span>
            <span className="stat-tile-sub">
              Over {lastOverSummary.over}
              {lastOverSummary.wickets > 0
                ? ` • ${lastOverSummary.wickets} wkt${lastOverSummary.wickets === 1 ? "" : "s"}`
                : ""}
            </span>
          </div>

          <div className="stat-tile">
            <span className="stat-tile-label">Dot Balls</span>
            <span className="stat-tile-value">{active.dotBalls}</span>
            <span className="stat-tile-sub">
              {active.dotPct}% of {active.legalBalls} balls
            </span>
          </div>

          <div className="stat-tile">
            <span className="stat-tile-label">Top Scorer</span>
            <span className="stat-tile-value">
              {topScorer ? `${topScorer.runs} (${topScorer.balls})` : "—"}
            </span>
            <span className="stat-tile-sub">
              {topScorer ? `${topScorer.name}${topScorer.isOut ? "" : "*"}` : "No runs yet"}
            </span>
          </div>
        </div>
      )}

      <div className="section-header">
        <h2>Ball-by-Ball Commentary</h2>
        <span className="section-meta tabular">
          {balls.length > 0
            ? `Showing ${startIndex + 1}–${Math.min(startIndex + BALLS_PER_PAGE, balls.length)} of ${balls.length}`
            : "Newest first"}
        </span>
      </div>

      {loading && balls.length === 0 ? (
        <div className="ball-list" aria-label="Loading ball feed">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="skeleton-card">
              <div className="skeleton skeleton-circle" />
              <div className="skeleton-lines">
                <div className="skeleton sk-line" />
                <div className="skeleton sk-short" />
              </div>
            </div>
          ))}
        </div>
      ) : balls.length === 0 ? (
        <div className="empty-state-card">
          <div className="empty-icon-wrap">
            <Activity size={22} />
          </div>
          <p className="empty-title">Waiting for first delivery...</p>
          <p className="muted">
            Enable AUTO_SIMULATE_DEMO=true in server/.env or click Simulate Ball as admin.
          </p>
        </div>
      ) : (
        <>
          <div className="ball-list">
            {visibleBalls.map((ball, idx) => {
              const badge = getBallBadge(ball);
              const hlClass = ball.isWicket
                ? "hl-w"
                : ball.runs === 6
                  ? "hl-6"
                  : ball.runs === 4
                    ? "hl-4"
                    : "";
              const overLabel = `${ball.over - 1}.${ball.ballInOver}`;
              const prevBall = visibleBalls[idx - 1];
              const showOverDivider =
                ball.isLegal &&
                ball.ballInOver === 6 &&
                prevBall &&
                (prevBall.over !== ball.over ||
                  prevBall.innings !== ball.innings ||
                  prevBall.cycle !== ball.cycle);

              const overSum = showOverDivider
                ? getOverSummary(balls, ball.cycle, ball.innings, ball.over)
                : null;

              return (
                <Fragment key={ball.seq}>
                  {showOverDivider && (
                    <div className="over-divider" role="separator">
                      <span className="over-divider-pill tabular">
                        End of Over {ball.over} • {overSum.runs} run{overSum.runs === 1 ? "" : "s"}
                        {overSum.wickets > 0
                          ? ` • ${overSum.wickets} wkt${overSum.wickets === 1 ? "" : "s"}`
                          : ""}
                      </span>
                    </div>
                  )}

                  <article className={`ball-card ${hlClass}`}>
                    <div className="ball-meta tabular">
                      <span className="over-label">{overLabel}</span>
                      <span className="seq-label">#{ball.seq}</span>
                    </div>

                    <span className={`ball-badge-lg tabular ${badge.cls}`}>{badge.label}</span>

                    <div className="ball-body">
                      <p className="ball-summary">
                        {shortPlayerName(ball.bowler)} to {shortPlayerName(ball.batter)} •{" "}
                        {badge.text}
                      </p>
                      <p className="ball-commentary">
                        {ball.commentary || "Generating commentary..."}
                      </p>
                    </div>
                  </article>
                </Fragment>
              );
            })}
          </div>

          {totalPages > 1 && (
            <nav className="pagination-bar" aria-label="Commentary pages">
              <button
                type="button"
                className="btn-soft pagination-btn"
                disabled={safePage <= 1}
                onClick={() => handlePageChange(safePage - 1)}
              >
                <ChevronLeft size={15} />
                <span>Previous</span>
              </button>

              <span className="pagination-info tabular">
                Page <strong>{safePage}</strong> of <strong>{totalPages}</strong>
              </span>

              <button
                type="button"
                className="btn-soft pagination-btn"
                disabled={safePage >= totalPages}
                onClick={() => handlePageChange(safePage + 1)}
              >
                <span>Next</span>
                <ChevronRight size={15} />
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
