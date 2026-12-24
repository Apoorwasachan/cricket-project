import { useState } from "react";
import TeamCrest from "./TeamCrest.jsx";

export default function ScorecardView({ match, summary }) {
  const { inn1, inn2 } = summary;
  const [selectedInnings, setSelectedInnings] = useState(
    match?.currentInnings === 2 && inn2.balls.length > 0 ? 2 : 1
  );

  const data = selectedInnings === 2 ? inn2 : inn1;
  const battingTeam =
    selectedInnings === 1 ? match?.teamA || "IND" : match?.teamB || "AUS";
  const bowlingTeam =
    selectedInnings === 1 ? match?.teamB || "AUS" : match?.teamA || "IND";

  return (
    <section className="panel" aria-label="Full match scorecard">
      <div className="innings-tabs" role="tablist" aria-label="Select innings">
        <button
          type="button"
          role="tab"
          aria-selected={selectedInnings === 1}
          className={`innings-tab-btn tabular ${selectedInnings === 1 ? "active" : ""}`}
          onClick={() => setSelectedInnings(1)}
        >
          {match?.teamA || "IND"} {inn1.runs}/{inn1.wickets} ({inn1.overs})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={selectedInnings === 2}
          className={`innings-tab-btn tabular ${selectedInnings === 2 ? "active" : ""}`}
          onClick={() => setSelectedInnings(2)}
        >
          {match?.teamB || "AUS"} {inn2.runs}/{inn2.wickets} ({inn2.overs})
        </button>
      </div>

      {data.balls.length === 0 ? (
        <div className="empty-state-card">
          <p className="empty-title">Innings {selectedInnings} has not started yet.</p>
          <p className="muted">Batting and bowling figures appear here live as deliveries are bowled.</p>
        </div>
      ) : (
        <>
          <div className="scorecard-table-wrap">
            <div className="scorecard-table-head">
              <div className="team-identity">
                <TeamCrest
                  code={battingTeam}
                  variant={battingTeam === match?.teamA ? "primary" : "secondary"}
                  size={30}
                />
                <strong>{battingTeam} Batting</strong>
              </div>
              <span className="muted tabular">
                <strong style={{ color: "var(--text)" }}>
                  {data.runs}/{data.wickets}
                </strong>{" "}
                ({data.overs} ov • RR {data.runRate})
              </span>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table className="sc-table">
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
                  {data.batters.map((bt) => (
                    <tr key={bt.name} className={bt.isOut ? "" : "not-out-row"}>
                      <td>
                        <strong>
                          {bt.name}
                          {!bt.isOut ? "*" : ""}
                        </strong>
                        <span className="sc-dismissal">{bt.dismissal}</span>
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

            <div className="sc-summary-row tabular">
              <span className="muted">
                Extras: <strong>{data.extras.total}</strong> (wd {data.extras.wide}, nb{" "}
                {data.extras.noball}, b {data.extras.bye}, lb {data.extras.legbye})
              </span>
              <span>
                Total: <strong>{data.runs}/{data.wickets}</strong> ({data.overs} ov)
              </span>
            </div>
          </div>

          <div className="scorecard-table-wrap">
            <div className="scorecard-table-head">
              <div className="team-identity">
                <TeamCrest
                  code={bowlingTeam}
                  variant={bowlingTeam === match?.teamA ? "primary" : "secondary"}
                  size={30}
                />
                <strong>{bowlingTeam} Bowling</strong>
              </div>
              <span className="muted tabular">Dot balls: {data.dotBalls} ({data.dotPct}%)</span>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table className="sc-table">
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
                  {data.bowlers.map((bw) => (
                    <tr key={bw.name}>
                      <td><strong>{bw.name}</strong></td>
                      <td className="num tabular">{bw.overs}</td>
                      <td className="num tabular">{bw.runs}</td>
                      <td className="num tabular"><strong>{bw.wickets}</strong></td>
                      <td className="num tabular">{bw.econ}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
