import { Ball, Match } from "../models/index.js";
import { AppError } from "../utils/appError.js";
import { generateLlmText, isLlmConfigured, parseLlmJson } from "./llmClient.js";
import { calculateRunRate, formatOvers } from "./scorecardService.js";
import { broadcastCommentary, broadcastInningsSummary } from "./wsHub.js";

/**
 * M6(a): Builds a single line of grounded commentary using ONLY the given ball fields.
 * Never invents history, player records, or numbers outside the delivery.
 */
export function buildGroundedCommentary(ball) {
  const overLabel = `${ball.over - 1}.${ball.isLegal ? ball.ballInOver : Math.max(0, ball.ballInOver)}`;
  const prefix = `${ball.bowler} to ${ball.batter}`;
  const score = `${ball.scoreboard.runs}/${ball.scoreboard.wickets}`;

  if (ball.isWicket) {
    const how = ball.wicketType || "out";
    return `WICKET! ${prefix}, ${how}! Score moves to ${score} (${ball.scoreboard.overs} ov).`;
  }

  if (ball.extraType === "wide") {
    return `Wide ball from ${ball.bowler} (${ball.extraRuns} extra) to ${ball.batter}; ${score}.`;
  }

  if (ball.extraType === "noball") {
    const batNote = ball.runs > 0 ? ` and ${ball.runs} off the bat` : "";
    return `No-ball by ${ball.bowler} (${ball.extraRuns} extra${batNote}) to ${ball.batter}; ${score}.`;
  }

  if (ball.extraType === "bye" || ball.extraType === "legbye") {
    return `${prefix}, ${ball.extraRuns} ${ball.extraType} run${ball.extraRuns === 1 ? "" : "s"}. Score ${score}.`;
  }

  if (ball.runs === 6) {
    return `SIX! ${prefix} launches it over the rope. ${score} after ${ball.scoreboard.overs} ov.`;
  }
  if (ball.runs === 4) {
    return `FOUR! ${prefix} finds the boundary gap. ${score} after ${ball.scoreboard.overs} ov.`;
  }
  if (ball.runs === 0) {
    return `Dot ball — ${prefix}, no run scored (${overLabel} ov).`;
  }

  return `${prefix}, ${ball.runs} run${ball.runs === 1 ? "" : "s"} taken. Score ${score}.`;
}

/**
 * Uses the configured LLM to phrase 1 crisp line of commentary from ball JSON ONLY.
 * Falls back cleanly to deterministic grounded commentary on error or local mode.
 */
async function generateCommentaryText(ball) {
  const fallback = buildGroundedCommentary(ball);
  if (!isLlmConfigured()) {
    return fallback;
  }

  const ballFacts = {
    over: `${ball.over - 1}.${ball.ballInOver}`,
    batter: ball.batter,
    bowler: ball.bowler,
    runsOffBat: ball.runs,
    extraType: ball.extraType,
    extraRuns: ball.extraRuns,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    scoreAfterBall: `${ball.scoreboard.runs}/${ball.scoreboard.wickets}`,
    oversAfterBall: ball.scoreboard.overs,
  };

  try {
    const text = await generateLlmText({
      systemPrompt:
        "You are a live cricket commentator. Write EXACTLY ONE energetic commentary sentence (max 20 words) using ONLY the JSON ball facts provided. Never invent player history, previous balls, stadium details, or numbers not in the JSON. No quotes, no hashtags, no markdown.",
      userPrompt: JSON.stringify(ballFacts),
      temperature: 0.4,
      maxTokens: 60,
    });

    if (text) {
      return text.replace(/\s+/g, " ").replace(/^["']|["']$/g, "").trim();
    }
  } catch (err) {
    console.warn(`[AI commentary] LLM failed for ${ball.matchId}#${ball.seq}, using fallback:`, err.message);
  }

  return fallback;
}

/**
 * Fires asynchronous, non-blocking commentary generation after a ball is recorded
 * and already broadcast over WebSocket.
 */
export function scheduleBallCommentary(ball) {
  setImmediate(async () => {
    try {
      const commentary = await generateCommentaryText(ball);
      await Ball.updateOne(
        { matchId: ball.matchId, seq: ball.seq },
        { $set: { commentary } }
      );
      broadcastCommentary(ball.matchId, ball.seq, commentary);
    } catch (err) {
      console.error(`[AI commentary] failed for ${ball.matchId}#${ball.seq}:`, err.message);
    }
  });
}

const REFUSAL_MESSAGE =
  "I can only answer questions supported by the recorded match data. Try asking about the score, overs, run rate, top scorer, top wicket-taker, boundaries, extras, last over, or a specific player's stats.";

function normalizeNameForSearch(name) {
  return String(name || "").toLowerCase().replace(/[^a-z\s]/g, " ").trim();
}

function findMentionedPlayer(questionLower, playerNames) {
  for (const name of playerNames) {
    const clean = normalizeNameForSearch(name);
    const parts = clean.split(/\s+/).filter((p) => p.length >= 3);
    if (questionLower.includes(name.toLowerCase())) return name;
    if (parts.some((part) => new RegExp(`\\b${part}\\b`, "i").test(questionLower))) {
      return name;
    }
  }
  return null;
}

/**
 * M6(b): Grounded "Ask the match" Q&A using ONLY stored MongoDB ball records.
 * Every number comes directly from stored deliveries. Unanswerable questions are refused.
 */
export async function answerMatchQuestion(matchId, question) {
  const match = await Match.findById(matchId).lean();
  if (!match) {
    throw new AppError(`Match not found: ${matchId}`, 404);
  }

  const q = String(question || "").trim();
  const qLower = q.toLowerCase();

  // Explicitly refuse questions about unsupported / external / future topics
  const unsupportedPatterns = [
    /\b(weather|rain|pitch|stadium|venue|city|umpire|referee|toss|crowd|ticket|tv|channel)\b/i,
    /\b(who will win|who is going to win|predict|prediction|odds|bet|betting|chance|probability)\b/i,
    /\b(age|wife|salary|height|born|birthday|career|ipl|world cup|ranking|icc|test match)\b/i,
    /\b(captain|coach|net worth|injury|history|previous match|next match)\b/i,
  ];
  if (unsupportedPatterns.some((pattern) => pattern.test(qLower))) {
    return { answer: REFUSAL_MESSAGE, grounded: false };
  }

  const balls = await Ball.find({
    matchId,
    cycle: match.cycle,
  })
    .sort({ seq: 1 })
    .lean();

  if (balls.length === 0) {
    return {
      answer: "No deliveries have been recorded yet for this match.",
      grounded: true,
    };
  }

  const currentInningsBalls = balls.filter((b) => b.innings === match.currentInnings);
  const scopeBalls = currentInningsBalls.length > 0 ? currentInningsBalls : balls;

  // Compute exact batting & bowling stats from stored balls
  const batterStats = new Map();
  const bowlerStats = new Map();
  const extras = { total: 0, wide: 0, noball: 0, bye: 0, legbye: 0 };
  let totalFours = 0;
  let totalSixes = 0;

  for (const b of scopeBalls) {
    if (!batterStats.has(b.batter)) {
      batterStats.set(b.batter, { name: b.batter, runs: 0, balls: 0, fours: 0, sixes: 0 });
    }
    const bs = batterStats.get(b.batter);
    bs.runs += b.runs || 0;
    if (b.extraType !== "wide") {
      bs.balls += 1;
    }
    if (b.runs === 4) {
      bs.fours += 1;
      totalFours += 1;
    }
    if (b.runs === 6) {
      bs.sixes += 1;
      totalSixes += 1;
    }

    if (!bowlerStats.has(b.bowler)) {
      bowlerStats.set(b.bowler, { name: b.bowler, runs: 0, legalBalls: 0, wickets: 0 });
    }
    const bw = bowlerStats.get(b.bowler);
    bw.runs += (b.runs || 0) + (b.extraType === "wide" || b.extraType === "noball" ? b.extraRuns || 0 : 0);
    if (b.isLegal) bw.legalBalls += 1;
    if (b.isWicket) bw.wickets += 1;

    if (b.extraRuns > 0) {
      extras.total += b.extraRuns;
      if (extras[b.extraType] !== undefined) {
        extras[b.extraType] += b.extraRuns;
      }
    }
  }

  const latestBall = scopeBalls[scopeBalls.length - 1];
  const scoreRuns = latestBall.totalRuns;
  const scoreWickets = latestBall.totalWickets;
  const scoreLegalBalls = latestBall.legalBalls;
  const scoreOvers = formatOvers(scoreLegalBalls);
  const scoreRR = calculateRunRate(scoreRuns, scoreLegalBalls);

  // When an LLM is configured, pass ONLY verified MongoDB aggregates so it cannot invent stats.
  if (isLlmConfigured()) {
    const battersSorted = [...batterStats.values()].sort(
      (a, b) => b.runs - a.runs || a.balls - b.balls
    );
    const bowlersSorted = [...bowlerStats.values()].sort(
      (a, b) => b.wickets - a.wickets || a.runs - b.runs
    );
    const lastOverBalls = scopeBalls.filter((b) => b.over === latestBall.over);
    const facts = {
      match: match.title,
      battingTeam: match.battingTeam,
      bowlingTeam: match.bowlingTeam,
      innings: latestBall.innings,
      score: `${scoreRuns}/${scoreWickets}`,
      overs: scoreOvers,
      legalBalls: scoreLegalBalls,
      runRate: scoreRR,
      topScorer: battersSorted[0] || null,
      topWicketTaker: bowlersSorted[0]
        ? {
            name: bowlersSorted[0].name,
            wickets: bowlersSorted[0].wickets,
            runsConceded: bowlersSorted[0].runs,
            overs: formatOvers(bowlersSorted[0].legalBalls),
          }
        : null,
      batters: battersSorted,
      bowlers: bowlersSorted.map((bw) => ({
        name: bw.name,
        wickets: bw.wickets,
        runsConceded: bw.runs,
        overs: formatOvers(bw.legalBalls),
        economy: calculateRunRate(bw.runs, bw.legalBalls),
      })),
      boundaries: { fours: totalFours, sixes: totalSixes, total: totalFours + totalSixes },
      extras,
      lastOver: {
        over: latestBall.over,
        runs: lastOverBalls.reduce((sum, b) => sum + (b.runs || 0) + (b.extraRuns || 0), 0),
        wickets: lastOverBalls.filter((b) => b.isWicket).length,
        deliveries: lastOverBalls.length,
      },
      lastBall: {
        over: `${latestBall.over - 1}.${latestBall.ballInOver}`,
        batter: latestBall.batter,
        bowler: latestBall.bowler,
        runs: latestBall.runs,
        extraType: latestBall.extraType,
        extraRuns: latestBall.extraRuns,
        isWicket: latestBall.isWicket,
        wicketType: latestBall.wicketType,
      },
    };

    try {
      const llmAnswer = await generateLlmText({
        systemPrompt: `You are Krikbuzz Live's grounded cricket Q&A assistant. Answer the user's question concisely (1-2 sentences) using ONLY the verified JSON match facts provided. NEVER invent, estimate, or infer any number, player, or event not explicitly in the JSON. If the JSON does not contain enough information to answer, reply EXACTLY: "${REFUSAL_MESSAGE}"`,
        userPrompt: `Question: ${q}\n\nVerified Match Facts:\n${JSON.stringify(facts)}`,
        temperature: 0,
        maxTokens: 140,
      });

      if (llmAnswer) {
        const refused = llmAnswer.toLowerCase().includes("can only answer questions supported by the recorded match data");
        return { answer: llmAnswer, grounded: !refused };
      }
    } catch (err) {
      console.warn("[AI ask] LLM failed, falling back to deterministic engine:", err.message);
    }
  }

  // 1. Top scorer / highest run scorer
  if (/(top|highest|best|leading).*(scor|run)|most runs|who scored the most/.test(qLower)) {
    const sorted = [...batterStats.values()].sort((a, b) => b.runs - a.runs || a.balls - b.balls);
    const top = sorted[0];
    return {
      answer: `Top scorer in innings ${latestBall.innings}: ${top.name} with ${top.runs} runs off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes).`,
      grounded: true,
    };
  }

  // 2. Top wicket-taker / leading bowler
  if (/(top|highest|best|leading).*(wicket|bowl)|most wickets|who took the most/.test(qLower)) {
    const sorted = [...bowlerStats.values()].sort(
      (a, b) => b.wickets - a.wickets || a.runs - b.runs
    );
    const top = sorted[0];
    if (top.wickets === 0) {
      return {
        answer: `No wickets have fallen yet in innings ${latestBall.innings} (${scoreRuns}/${scoreWickets} in ${scoreOvers} overs).`,
        grounded: true,
      };
    }
    return {
      answer: `Top wicket-taker in innings ${latestBall.innings}: ${top.name} with ${top.wickets} wicket${top.wickets === 1 ? "" : "s"} for ${top.runs} runs in ${formatOvers(top.legalBalls)} overs.`,
      grounded: true,
    };
  }

  // 3. Specific player mentioned in question
  const mentionedBatter = findMentionedPlayer(qLower, [...batterStats.keys()]);
  const mentionedBowler = findMentionedPlayer(qLower, [...bowlerStats.keys()]);

  if (mentionedBatter && /(run|score|bat|ball|four|six|strike)/.test(qLower)) {
    const s = batterStats.get(mentionedBatter);
    const sr = s.balls > 0 ? ((s.runs / s.balls) * 100).toFixed(1) : "0.0";
    return {
      answer: `${s.name} has scored ${s.runs} runs off ${s.balls} balls (${s.fours} fours, ${s.sixes} sixes, SR ${sr}) in innings ${latestBall.innings}.`,
      grounded: true,
    };
  }

  if (mentionedBowler && /(wicket|bowl|econom|over|concede)/.test(qLower)) {
    const b = bowlerStats.get(mentionedBowler);
    const econ = calculateRunRate(b.runs, b.legalBalls);
    return {
      answer: `${b.name} has taken ${b.wickets} wicket${b.wickets === 1 ? "" : "s"} conceding ${b.runs} runs in ${formatOvers(b.legalBalls)} overs (economy ${econ}).`,
      grounded: true,
    };
  }

  // 4. Last over summary
  if (/\b(last|recent|current|latest)\s+over\b/.test(qLower)) {
    const targetOver = latestBall.over;
    const overBalls = scopeBalls.filter((b) => b.over === targetOver);
    const overRuns = overBalls.reduce((sum, b) => sum + (b.runs || 0) + (b.extraRuns || 0), 0);
    const overWickets = overBalls.filter((b) => b.isWicket).length;
    return {
      answer: `Over ${targetOver} (innings ${latestBall.innings}): ${overRuns} runs, ${overWickets} wicket${overWickets === 1 ? "" : "s"} across ${overBalls.length} deliver${overBalls.length === 1 ? "y" : "ies"}.`,
      grounded: true,
    };
  }

  // 5. Last ball summary
  if (/\b(last|latest|recent)\s+(ball|delivery)\b/.test(qLower)) {
    const detail = latestBall.commentary || buildGroundedCommentary({
      ...latestBall,
      scoreboard: {
        runs: scoreRuns,
        wickets: scoreWickets,
        overs: scoreOvers,
        runRate: scoreRR,
      },
    });
    return { answer: detail, grounded: true };
  }

  // 6. Boundaries (fours / sixes)
  if (/\b(six|sixes|four|fours|boundar)/.test(qLower)) {
    return {
      answer: `Boundaries in innings ${latestBall.innings}: ${totalFours} four${totalFours === 1 ? "" : "s"} and ${totalSixes} six${totalSixes === 1 ? "" : "es"} (${totalFours + totalSixes} total).`,
      grounded: true,
    };
  }

  // 7. Extras (wides / noballs / byes)
  if (/\b(extra|extras|wide|wides|no\s*ball|noball|bye|byes)\b/.test(qLower)) {
    return {
      answer: `Extras in innings ${latestBall.innings}: ${extras.total} total (${extras.wide} wides, ${extras.noball} no-balls, ${extras.bye} byes, ${extras.legbye} leg-byes).`,
      grounded: true,
    };
  }

  // 8. Total wickets
  if (/\b(wicket|wickets|out)\b/.test(qLower)) {
    return {
      answer: `${scoreWickets} wicket${scoreWickets === 1 ? "" : "s"} fallen in innings ${latestBall.innings} (${scoreRuns}/${scoreWickets} in ${scoreOvers} overs).`,
      grounded: true,
    };
  }

  // 9. Current score / overs / run rate / summary
  if (/\b(score|total|run rate|runs|over|overs|status|summary|how many balls)\b/.test(qLower)) {
    return {
      answer: `${match.battingTeam} are ${scoreRuns}/${scoreWickets} in ${scoreOvers} overs (innings ${latestBall.innings}, run rate ${scoreRR}, ${scoreLegalBalls} legal balls recorded).`,
      grounded: true,
    };
  }

  // Default strict refusal — never guess or fabricate stats
  return { answer: REFUSAL_MESSAGE, grounded: false };
}

/**
 * G2: Builds a grounded 3-highlight innings summary from stored ball records ONLY.
 */
export function buildGroundedInningsSummary(balls, matchInfo) {
  if (!balls || balls.length === 0) {
    return null;
  }

  const last = balls[balls.length - 1];
  const totalRuns = last.totalRuns ?? 0;
  const totalWickets = last.totalWickets ?? 0;
  const legalBalls = last.legalBalls ?? 0;
  const overs = formatOvers(legalBalls);
  const runRate = calculateRunRate(totalRuns, legalBalls);

  const batters = new Map();
  const bowlers = new Map();
  let fours = 0;
  let sixes = 0;
  let extras = 0;

  for (const b of balls) {
    if (!batters.has(b.batter)) {
      batters.set(b.batter, { name: b.batter, runs: 0, balls: 0, fours: 0, sixes: 0 });
    }
    const bt = batters.get(b.batter);
    bt.runs += b.runs || 0;
    if (b.extraType !== "wide") bt.balls += 1;
    if (b.runs === 4) {
      bt.fours += 1;
      fours += 1;
    }
    if (b.runs === 6) {
      bt.sixes += 1;
      sixes += 1;
    }

    if (!bowlers.has(b.bowler)) {
      bowlers.set(b.bowler, { name: b.bowler, wickets: 0, runs: 0, legalBalls: 0 });
    }
    const bw = bowlers.get(b.bowler);
    bw.runs +=
      (b.runs || 0) +
      (b.extraType === "wide" || b.extraType === "noball" ? b.extraRuns || 0 : 0);
    if (b.isLegal) bw.legalBalls += 1;
    if (b.isWicket) bw.wickets += 1;

    extras += b.extraRuns || 0;
  }

  const topBatter = [...batters.values()].sort(
    (a, b) => b.runs - a.runs || a.balls - b.balls
  )[0];
  const topBowler = [...bowlers.values()].sort(
    (a, b) => b.wickets - a.wickets || a.runs - b.runs
  )[0];

  const h1 = `${matchInfo.battingTeam} finished innings ${matchInfo.innings} at ${totalRuns}/${totalWickets} in ${overs} overs (CRR ${runRate}).`;
  const h2 = topBatter
    ? `Top batter: ${topBatter.name} scored ${topBatter.runs} off ${topBatter.balls} balls (${topBatter.fours} fours, ${topBatter.sixes} sixes).`
    : `Boundary count: ${fours} fours and ${sixes} sixes.`;
  const h3 =
    topBowler && topBowler.wickets > 0
      ? `Bowling standout: ${topBowler.name} took ${topBowler.wickets}/${topBowler.runs} in ${formatOvers(topBowler.legalBalls)} overs.`
      : `Team hitting: ${fours} fours, ${sixes} sixes, and ${extras} extras conceded.`;

  return {
    innings: matchInfo.innings,
    battingTeam: matchInfo.battingTeam,
    bowlingTeam: matchInfo.bowlingTeam,
    score: `${totalRuns}/${totalWickets}`,
    overs,
    runRate,
    highlights: [h1, h2, h3],
  };
}

/**
 * G2: Generates and broadcasts a 3-highlight AI innings summary asynchronously
 * when an innings ends (never blocks the live feed).
 */
export function scheduleInningsSummary(matchId, cycle, innings, matchInfo) {
  setImmediate(async () => {
    try {
      const balls = await Ball.find({ matchId, cycle, innings })
        .sort({ seq: 1 })
        .lean();

      const summary = buildGroundedInningsSummary(balls, { ...matchInfo, innings });
      if (!summary) return;

      if (isLlmConfigured()) {
        try {
          const raw = await generateLlmText({
            systemPrompt:
              'You summarize a completed cricket innings. Return ONLY strict JSON: {"highlights": ["...", "...", "..."]} with EXACTLY 3 crisp sentences using ONLY the numbers and names in the JSON facts. Never invent any stats.',
            userPrompt: JSON.stringify(summary),
            temperature: 0.3,
            maxTokens: 200,
            jsonMode: true,
          });
          const parsed = parseLlmJson(raw);
          if (
            parsed &&
            Array.isArray(parsed.highlights) &&
            parsed.highlights.length === 3 &&
            parsed.highlights.every((h) => typeof h === "string" && h.trim().length > 0)
          ) {
            summary.highlights = parsed.highlights.map((h) => h.trim());
          }
        } catch (err) {
          console.warn(`[AI innings summary] LLM failed, using grounded fallback:`, err.message);
        }
      }

      broadcastInningsSummary(matchId, summary);
    } catch (err) {
      console.error(`[AI innings summary] failed for ${matchId} inn ${innings}:`, err.message);
    }
  });
}
