/**
 * Pure frontend analytics derived strictly from real stored `balls` records.
 * Zero hardcoded mock stats — every number comes from the active match cycle.
 */

export function formatOvers(legalBalls) {
  const safe = Math.max(0, Math.floor(legalBalls || 0));
  return `${Math.floor(safe / 6)}.${safe % 6}`;
}

export function calcRate(runs, legalBalls) {
  if (!legalBalls || legalBalls <= 0) return "0.00";
  return (runs / (legalBalls / 6)).toFixed(2);
}

export function shortPlayerName(name) {
  if (!name) return "";
  const parts = String(name).trim().split(/\s+/);
  return parts[parts.length - 1];
}

export function getInitials(name) {
  return String(name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

export function getBallBadge(ball) {
  if (ball.isWicket) return { label: "W", cls: "ball-w", text: "Wicket" };
  if (ball.extraType === "wide") return { label: `${ball.extraRuns}wd`, cls: "ball-ex", text: `Wide +${ball.extraRuns}` };
  if (ball.extraType === "noball") return { label: `${ball.extraRuns}nb`, cls: "ball-ex", text: ball.runs ? `No-ball +${ball.extraRuns} & ${ball.runs}` : `No-ball +${ball.extraRuns}` };
  if (ball.extraType === "bye") return { label: `${ball.extraRuns}b`, cls: "ball-ex", text: `${ball.extraRuns} bye${ball.extraRuns === 1 ? "" : "s"}` };
  if (ball.extraType === "legbye") return { label: `${ball.extraRuns}lb`, cls: "ball-ex", text: `${ball.extraRuns} leg-bye` };
  if (ball.runs === 6) return { label: "6", cls: "ball-6", text: "SIX!" };
  if (ball.runs === 4) return { label: "4", cls: "ball-4", text: "FOUR!" };
  if (ball.runs === 0) return { label: "0", cls: "ball-0", text: "Dot ball" };
  return { label: String(ball.runs), cls: "ball-r", text: `${ball.runs} run${ball.runs === 1 ? "" : "s"}` };
}

export function computeInningsData(allBalls, match, targetInnings) {
  const activeCycle = match?.cycle ?? 1;
  const scope = allBalls
    .filter((b) => b.cycle === activeCycle && b.innings === targetInnings)
    .sort((a, b) => a.seq - b.seq);

  const battersMap = new Map();
  const bowlersMap = new Map();
  const extras = { total: 0, wide: 0, noball: 0, bye: 0, legbye: 0 };
  let dotBalls = 0;

  for (const b of scope) {
    if (!battersMap.has(b.batter)) {
      battersMap.set(b.batter, {
        name: b.batter,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        isOut: false,
        dismissal: "not out",
      });
    }
    const bat = battersMap.get(b.batter);
    bat.runs += b.runs || 0;
    if (b.extraType !== "wide") bat.balls += 1;
    if (b.runs === 4) bat.fours += 1;
    if (b.runs === 6) bat.sixes += 1;
    if (b.isWicket) {
      bat.isOut = true;
      bat.dismissal = `${b.wicketType || "out"} b ${shortPlayerName(b.bowler)}`;
    }

    if (!bowlersMap.has(b.bowler)) {
      bowlersMap.set(b.bowler, {
        name: b.bowler,
        runs: 0,
        legalBalls: 0,
        wickets: 0,
      });
    }
    const bowl = bowlersMap.get(b.bowler);
    bowl.runs +=
      (b.runs || 0) +
      (b.extraType === "wide" || b.extraType === "noball" ? b.extraRuns || 0 : 0);
    if (b.isLegal) bowl.legalBalls += 1;
    if (b.isWicket) bowl.wickets += 1;

    if (b.extraRuns > 0) {
      extras.total += b.extraRuns;
      if (extras[b.extraType] !== undefined) extras[b.extraType] += b.extraRuns;
    }

    if (b.isLegal && (b.runs || 0) === 0 && (b.extraRuns || 0) === 0) {
      dotBalls += 1;
    }
  }

  const batters = [...battersMap.values()].map((bt) => ({
    ...bt,
    sr: bt.balls > 0 ? ((bt.runs / bt.balls) * 100).toFixed(2) : "0.00",
  }));

  const bowlers = [...bowlersMap.values()].map((bw) => ({
    ...bw,
    overs: formatOvers(bw.legalBalls),
    econ: calcRate(bw.runs, bw.legalBalls),
  }));

  const last = scope[scope.length - 1] || null;
  const runs = last ? last.scoreboard?.runs ?? last.totalRuns ?? 0 : 0;
  const wickets = last ? last.scoreboard?.wickets ?? last.totalWickets ?? 0 : 0;
  const legalBalls = last ? last.scoreboard?.legalBalls ?? last.legalBalls ?? 0 : 0;

  return {
    innings: targetInnings,
    balls: scope,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calcRate(runs, legalBalls),
    batters,
    bowlers,
    extras,
    dotBalls,
    dotPct: legalBalls > 0 ? Math.round((dotBalls / legalBalls) * 100) : 0,
    lastBall: last,
  };
}

export function computeMatchSummary(ballsNewestFirst, match) {
  const activeCycle = match?.cycle ?? 1;
  const currentInnings = match?.currentInnings ?? 1;
  const inn1 = computeInningsData(ballsNewestFirst, match, 1);
  const inn2 = computeInningsData(ballsNewestFirst, match, 2);
  const active = currentInnings === 2 ? inn2 : inn1;

  // All innings performers across current cycle
  const allCycleBatters = [...inn1.batters, ...inn2.batters];
  const allCycleBowlers = [...inn1.bowlers, ...inn2.bowlers];

  const topScorer = [...(active.batters.length > 0 ? active.batters : allCycleBatters)].sort(
    (a, b) => b.runs - a.runs || a.balls - b.balls
  )[0] || null;

  const bestBowler = [...(active.bowlers.length > 0 ? active.bowlers : allCycleBowlers)].sort(
    (a, b) => b.wickets - a.wickets || a.runs - b.runs
  )[0] || null;

  const mostBoundaries = [...(active.batters.length > 0 ? active.batters : allCycleBatters)]
    .map((b) => ({ ...b, totalBoundaries: b.fours + b.sixes }))
    .sort((a, b) => b.totalBoundaries - a.totalBoundaries || b.runs - a.runs)[0] || null;

  // Current over balls & last completed over
  const activeBallsAsc = active.balls;
  const latestBall = activeBallsAsc[activeBallsAsc.length - 1] || null;
  const currentOverNum = latestBall
    ? latestBall.over
    : Math.floor(active.legalBalls / 6) + 1;

  const currentOverBalls = activeBallsAsc.filter((b) => b.over === currentOverNum);
  const currentOverRuns = currentOverBalls.reduce(
    (sum, b) => sum + (b.runs || 0) + (b.extraRuns || 0),
    0
  );
  const currentOverWickets = currentOverBalls.filter((b) => b.isWicket).length;

  const prevOverNum = currentOverNum > 1 ? currentOverNum - 1 : null;
  const prevOverBalls = prevOverNum
    ? activeBallsAsc.filter((b) => b.over === prevOverNum)
    : [];
  const lastOverSummary = prevOverBalls.length > 0
    ? {
        over: prevOverNum,
        runs: prevOverBalls.reduce((sum, b) => sum + (b.runs || 0) + (b.extraRuns || 0), 0),
        wickets: prevOverBalls.filter((b) => b.isWicket).length,
      }
    : {
        over: currentOverNum,
        runs: currentOverRuns,
        wickets: currentOverWickets,
      };

  // Chase target calculation if in Innings 2
  const maxBalls = (match?.oversLimit ?? 20) * 6;
  const target = currentInnings === 2 && inn1.balls.length > 0 ? inn1.runs + 1 : null;
  const runsNeeded = target !== null ? Math.max(0, target - active.runs) : null;
  const ballsLeft = Math.max(0, maxBalls - active.legalBalls);
  const reqRate =
    target !== null && ballsLeft > 0 ? ((runsNeeded / (ballsLeft / 6))).toFixed(2) : null;

  // Active batters (last 2 unique batters in current innings) & current bowler
  const seenBatters = [];
  for (let i = activeBallsAsc.length - 1; i >= 0 && seenBatters.length < 2; i -= 1) {
    const nm = activeBallsAsc[i].batter;
    if (!seenBatters.includes(nm)) seenBatters.push(nm);
  }
  const activeBatters = seenBatters
    .map((nm) => active.batters.find((b) => b.name === nm))
    .filter(Boolean);
  const activeBowler = latestBall
    ? active.bowlers.find((b) => b.name === latestBall.bowler) || null
    : null;

  return {
    cycle: activeCycle,
    inn1,
    inn2,
    active,
    topScorer,
    bestBowler,
    mostBoundaries,
    latestBall,
    currentOverNum,
    currentOverBalls,
    currentOverRuns,
    currentOverWickets,
    lastOverSummary,
    target,
    runsNeeded,
    ballsLeft,
    reqRate,
    activeBatters,
    activeBowler,
  };
}
