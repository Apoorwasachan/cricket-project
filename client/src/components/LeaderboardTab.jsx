import { Trophy } from "lucide-react";
import { getInitials } from "../utils/matchStats.js";

export default function LeaderboardTab({
  leaderboard,
  loading,
  currentUserId,
  latestCompletedOver,
}) {
  const showPodium = leaderboard.length >= 3;

  return (
    <section className="panel" aria-label="Live leaderboard">
      <div className="section-header">
        <h2>
          <Trophy size={17} style={{ color: "var(--accent)" }} />
          Leaderboard
        </h2>
        <span className="section-meta tabular">
          {leaderboard.length} fan{leaderboard.length === 1 ? "" : "s"}
          {latestCompletedOver > 0 ? ` • Over ${latestCompletedOver}` : ""}
        </span>
      </div>

      {loading && leaderboard.length === 0 ? (
        <div className="skeleton-card">
          <div className="skeleton-lines">
            <div className="skeleton sk-line" />
            <div className="skeleton sk-line" />
            <div className="skeleton sk-short" />
          </div>
        </div>
      ) : leaderboard.length === 0 ? (
        <div className="empty-state-card">
          <div className="empty-icon-wrap">
            <Trophy size={20} />
          </div>
          <p className="empty-title">No scored predictions yet.</p>
          <p className="muted">Rankings appear here live after each completed over.</p>
        </div>
      ) : (
        <>
          {showPodium && (
            <div className="podium-grid" aria-label="Top three fans">
              {leaderboard.slice(0, 3).map((row) => (
                <div
                  key={row.userId}
                  className={`podium-card ${row.rank === 1 ? "first" : ""}`}
                >
                  <span className="podium-rank tabular">#{row.rank}</span>
                  <span className="avatar-circle" aria-hidden="true">
                    {getInitials(row.name)}
                  </span>
                  <span className="podium-name">{row.name}</span>
                  <span className="podium-pts tabular">{row.points} pts</span>
                  <span className="muted tabular" style={{ fontSize: "0.7rem" }}>
                    {row.exactHits ?? 0} exact
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="scorecard-table-wrap">
            <table className="sc-table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Fan</th>
                  <th className="num">Exact</th>
                  <th className="num">Points</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((row) => {
                  const isMe = currentUserId && row.userId === currentUserId;
                  return (
                    <tr key={row.userId} className={isMe ? "highlight-row" : ""}>
                      <td className="tabular muted"><strong>#{row.rank}</strong></td>
                      <td>
                        <div className="fan-cell">
                          <span className="avatar-circle" aria-hidden="true">
                            {getInitials(row.name)}
                          </span>
                          <span>
                            <strong>{row.name}</strong>
                            {isMe && <span className="you-badge">You</span>}
                          </span>
                        </div>
                      </td>
                      <td className="num tabular muted">{row.exactHits ?? 0}</td>
                      <td className="num tabular" style={{ color: "var(--brand)" }}>
                        <strong>{row.points}</strong>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
