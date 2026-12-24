import { Fragment } from "react";
import { Activity } from "lucide-react";
import { getBallBadge, shortPlayerName } from "../utils/matchStats.js";

function getOverSummary(balls, cycle, innings, over) {
  const inOver = balls.filter(
    (b) => b.cycle === cycle && b.innings === innings && b.over === over
  );
  const runs = inOver.reduce((sum, b) => sum + (b.runs || 0) + (b.extraRuns || 0), 0);
  const wickets = inOver.filter((b) => b.isWicket).length;
  return { runs, wickets };
}

export default function LiveFeedTab({ balls, loading, summary }) {
  const { active, lastOverSummary, topScorer } = summary || {};

  return (
    <section className="panel" aria-label="Ball by ball live feed">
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
          {balls.length > 0 ? `${balls.length} balls • Newest first` : "Newest first"}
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
        <div className="ball-list">
          {balls.map((ball, idx) => {
            const badge = getBallBadge(ball);
            const hlClass = ball.isWicket
              ? "hl-w"
              : ball.runs === 6
                ? "hl-6"
                : ball.runs === 4
                  ? "hl-4"
                  : "";
            const overLabel = `${ball.over - 1}.${ball.ballInOver}`;
            const prevBall = balls[idx - 1];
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
      )}
    </section>
  );
}
