/**
 * Pure cricket scoreboard helpers (M2).
 * Overs count ONLY legal deliveries (wides and no-balls do NOT increment overs).
 */

export function formatOvers(legalBalls) {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInCurrentOver = safeBalls % 6;
  return `${completedOvers}.${ballsInCurrentOver}`;
}

export function calculateRunRate(totalRuns, legalBalls) {
  if (!legalBalls || legalBalls <= 0) {
    return "0.00";
  }
  const oversPlayed = legalBalls / 6;
  return (totalRuns / oversPlayed).toFixed(2);
}

/**
 * Formats a Match document with computed scoreboard fields.
 */
export function formatMatchWithScoreboard(match) {
  const totalRuns = match.totalRuns ?? 0;
  const totalWickets = match.totalWickets ?? 0;
  const legalBalls = match.legalBalls ?? 0;

  return {
    id: match._id,
    title: match.title,
    teamA: match.teamA,
    teamB: match.teamB,
    status: match.status,
    cycle: match.cycle,
    currentInnings: match.currentInnings,
    oversLimit: match.oversLimit,
    lastSeq: match.lastSeq,
    battingTeam: match.battingTeam,
    bowlingTeam: match.bowlingTeam,
    scoreboard: {
      runs: totalRuns,
      wickets: totalWickets,
      legalBalls,
      overs: formatOvers(legalBalls),
      runRate: calculateRunRate(totalRuns, legalBalls),
    },
    updatedAt: match.updatedAt,
  };
}

/**
 * Formats a Ball document consistently for REST responses
 * (and later reused directly by WebSocket broadcasts in M3).
 */
export function formatBall(ball) {
  return {
    matchId: ball.matchId,
    cycle: ball.cycle,
    seq: ball.seq,
    innings: ball.innings,
    over: ball.over,
    ballInOver: ball.ballInOver,
    batter: ball.batter,
    bowler: ball.bowler,
    runs: ball.runs,
    extraType: ball.extraType,
    extraRuns: ball.extraRuns,
    isLegal: ball.isLegal,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    commentary: ball.commentary || "",
    scoreboard: {
      runs: ball.totalRuns,
      wickets: ball.totalWickets,
      legalBalls: ball.legalBalls,
      overs: formatOvers(ball.legalBalls),
      runRate: calculateRunRate(ball.totalRuns, ball.legalBalls),
    },
    createdAt: ball.createdAt,
  };
}
