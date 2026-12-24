import TeamCrest from "./TeamCrest.jsx";
import { getBallBadge, shortPlayerName } from "../utils/matchStats.js";

export default function MatchHeroBanner({
  match,
  summary,
  connectionState,
  showCreases = true,
}) {
  if (!match) return null;

  const {
    inn1,
    inn2,
    active,
    latestBall,
    currentOverNum,
    currentOverBalls,
    currentOverRuns,
    currentOverWickets,
    target,
    runsNeeded,
    ballsLeft,
    reqRate,
    activeBatters,
    activeBowler,
  } = summary;

  const isInn2 = match.currentInnings === 2;
  const maxBalls = (match.oversLimit || 20) * 6;
  const progressPct = target
    ? Math.min(100, Math.max(0, (active.runs / target) * 100))
    : Math.min(100, Math.max(0, (active.legalBalls / maxBalls) * 100));

  const milestone = latestBall
    ? latestBall.isWicket
      ? { type: "wicket", title: "WICKET!", sub: `${latestBall.batter} (${latestBall.wicketType || "out"})` }
      : latestBall.runs === 6
        ? { type: "six", title: "SIX!", sub: `${shortPlayerName(latestBall.batter)} clears the rope off ${shortPlayerName(latestBall.bowler)}` }
        : latestBall.runs === 4
          ? { type: "four", title: "FOUR!", sub: `${shortPlayerName(latestBall.batter)} hits the boundary off ${shortPlayerName(latestBall.bowler)}` }
          : null
    : null;

  const legalInCurrentOver = currentOverBalls.filter((b) => b.isLegal).length;
  const emptySlots = Math.max(0, 6 - legalInCurrentOver);

  return (
    <section className="hero-scoreboard" aria-label="Live match scoreboard" aria-live="polite">
      <div className="hero-sb-top">
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className={`live-pill ${connectionState === "live" ? "online" : "offline"}`}>
            <span className="live-pill-dot" />
            {connectionState === "live" ? "LIVE" : "RECONNECTING"}
          </span>
          <span className="muted tabular">
            {match.oversLimit}-Over Format • Innings {match.currentInnings}/2
          </span>
        </div>
        <span className="metric-chip tabular">
          Ball Seq <strong>#{match.lastSeq ?? latestBall?.seq ?? 0}</strong>
        </span>
      </div>

      {/* Horizontal Team Face-Off (teamA always left, teamB always right to match hero artwork) */}
      <div className="hero-sb-faceoff">
        {(() => {
          const leftTeam = match.teamA;
          const rightTeam = match.teamB;
          const leftBatting = match.battingTeam === leftTeam;
          const rightBatting = match.battingTeam === rightTeam;

          return (
            <>
              <div className="faceoff-side">
                <TeamCrest code={leftTeam} variant="primary" size={48} />
                <div>
                  <p className="faceoff-team-name">
                    {leftTeam} • {leftBatting ? "BATTING" : isInn2 ? "1ST INN" : "BOWLING"}
                  </p>
                  <p
                    className="faceoff-score tabular"
                    style={{ opacity: leftBatting || isInn2 ? 1 : 0.45 }}
                  >
                    {leftBatting ? (
                      <>
                        {active.runs}/{active.wickets}
                        <span className="faceoff-overs">{active.overs} ov</span>
                      </>
                    ) : isInn2 ? (
                      <>
                        {inn1.runs}/{inn1.wickets}
                        <span className="faceoff-overs">{inn1.overs} ov</span>
                      </>
                    ) : (
                      <span style={{ fontSize: "1rem", fontWeight: 700 }}>Yet to bat</span>
                    )}
                  </p>
                </div>
              </div>

              <span className="faceoff-vs">VS</span>

              <div className="faceoff-side right">
                <TeamCrest code={rightTeam} variant="secondary" size={48} />
                <div>
                  <p className="faceoff-team-name">
                    {rightTeam} • {rightBatting ? "BATTING" : isInn2 ? "1ST INN" : "BOWLING"}
                  </p>
                  <p
                    className="faceoff-score tabular"
                    style={{ opacity: rightBatting || isInn2 ? 1 : 0.45 }}
                  >
                    {rightBatting ? (
                      <>
                        {active.runs}/{active.wickets}
                        <span className="faceoff-overs">{active.overs} ov</span>
                      </>
                    ) : isInn2 ? (
                      <>
                        {inn1.runs}/{inn1.wickets}
                        <span className="faceoff-overs">{inn1.overs} ov</span>
                      </>
                    ) : (
                      <span style={{ fontSize: "1rem", fontWeight: 700 }}>Yet to bat</span>
                    )}
                  </p>
                </div>
              </div>
            </>
          );
        })()}
      </div>

      <div className="hero-stat-chips">
        <p className="status-line-text tabular">
          {target !== null
            ? `${match.battingTeam} need ${runsNeeded} runs from ${ballsLeft} balls`
            : `${match.battingTeam} setting the first-innings total`}
        </p>

        <div className="metric-chip-row tabular">
          <span className="metric-chip">
            CRR <strong>{active.runRate}</strong>
          </span>
          {reqRate !== null && (
            <span className="metric-chip">
              RRR <strong>{reqRate}</strong>
            </span>
          )}
          {target !== null && (
            <span className="metric-chip">
              Target <strong>{target}</strong>
            </span>
          )}
        </div>
      </div>

      <div className="progress-track" aria-hidden="true">
        <div className="progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      {milestone && (
        <div className={`event-banner ${milestone.type}`} role="status">
          <span className="event-banner-title">{milestone.title}</span>
          <span className="event-banner-sub">{milestone.sub}</span>
        </div>
      )}

      {showCreases && (activeBatters.length > 0 || activeBowler) && (
        <div className="crease-grid">
          <div className="crease-box">
            <table className="mini-table" aria-label="Batters at crease">
              <thead>
                <tr>
                  <th>Batter</th>
                  <th className="num">R</th>
                  <th className="num">B</th>
                  <th className="num">4s</th>
                  <th className="num">6s</th>
                  <th className="num">SR</th>
                </tr>
              </thead>
              <tbody>
                {activeBatters.map((bt, idx) => (
                  <tr key={bt.name}>
                    <td>
                      <strong>{bt.name}</strong>
                      {idx === 0 && !bt.isOut ? "*" : ""}
                    </td>
                    <td className="num tabular"><strong>{bt.runs}</strong></td>
                    <td className="num tabular">{bt.balls}</td>
                    <td className="num tabular">{bt.fours}</td>
                    <td className="num tabular">{bt.sixes}</td>
                    <td className="num tabular">{bt.sr}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {activeBowler && (
            <div className="crease-box">
              <table className="mini-table" aria-label="Active bowler">
                <thead>
                  <tr>
                    <th>Bowler</th>
                    <th className="num">O</th>
                    <th className="num">R</th>
                    <th className="num">W</th>
                    <th className="num">ECON</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>{activeBowler.name}</strong></td>
                    <td className="num tabular">{activeBowler.overs}</td>
                    <td className="num tabular">{activeBowler.runs}</td>
                    <td className="num tabular"><strong>{activeBowler.wickets}</strong></td>
                    <td className="num tabular">{activeBowler.econ}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="over-ribbon">
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span className="eyebrow tabular">Over {currentOverNum}</span>
          <div className="ball-circles" aria-label="Current over deliveries">
            {currentOverBalls.map((b) => {
              const badge = getBallBadge(b);
              return (
                <span key={b.seq} className={`ball-circle tabular ${badge.cls}`}>
                  {badge.label}
                </span>
              );
            })}
            {Array.from({ length: emptySlots }).map((_, i) => (
              <span key={`empty-${i}`} className="ball-circle empty" aria-hidden="true" />
            ))}
          </div>
        </div>
        <span className="muted tabular">
          <strong style={{ color: "var(--text)" }}>{currentOverRuns}</strong> runs
          {currentOverWickets > 0 ? ` • ${currentOverWickets} wkt` : ""}
        </span>
      </div>
    </section>
  );
}
