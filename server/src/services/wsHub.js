import { WebSocket, WebSocketServer } from "ws";
import { env } from "../config/env.js";
import { Ball, Match } from "../models/index.js";
import { formatBall } from "./scorecardService.js";

// Map<matchId, Set<clientState>>
const rooms = new Map();

let wss = null;
let heartbeatTimer = null;

function getOrCreateRoom(matchId) {
  let room = rooms.get(matchId);
  if (!room) {
    room = new Set();
    rooms.set(matchId, room);
  }
  return room;
}

function removeClient(matchId, client) {
  const room = rooms.get(matchId);
  if (!room) return;
  room.delete(client);
  if (room.size === 0) {
    rooms.delete(matchId);
  }
}

function safeSend(ws, payloadStr) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(payloadStr);
  }
}

/**
 * Delivers an event to every client in a match room.
 * Serializes JSON ONCE per event for fast <1s fan-out across 50+ clients.
 * Clients currently replaying missed balls queue live events so order is preserved.
 */
function broadcastToRoom(matchId, eventObj) {
  const room = rooms.get(matchId);
  if (!room || room.size === 0) return;

  const payloadStr = JSON.stringify(eventObj);

  for (const client of room) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;

    if (client.replaying) {
      client.queue.push({ eventObj, payloadStr });
    } else {
      if (eventObj.type === "ball" && eventObj.seq <= client.lastSentSeq) {
        continue;
      }
      if (eventObj.type === "ball") {
        client.lastSentSeq = eventObj.seq;
      }
      safeSend(client.ws, payloadStr);
    }
  }
}

export function broadcastBall(ball) {
  broadcastToRoom(ball.matchId, { type: "ball", ...ball });
}

export function broadcastCommentary(matchId, seq, commentary) {
  broadcastToRoom(matchId, { type: "commentary", matchId, seq, commentary });
}

export function broadcastChat(matchId, message) {
  broadcastToRoom(matchId, { type: "chat", matchId, message });
}

export function broadcastLeaderboard(matchId, leaderboard) {
  broadcastToRoom(matchId, { type: "leaderboard", matchId, leaderboard });
}

export function broadcastMatch(matchId, match) {
  broadcastToRoom(matchId, { type: "match", matchId, match });
}

export function broadcastInningsSummary(matchId, summary) {
  broadcastToRoom(matchId, { type: "innings_summary", matchId, summary });
}

/**
 * Handles a new WebSocket connection at /ws?matchId=<id>&since=<seq>.
 * Guarantee: every missed ball with seq > since is sent in strict ascending
 * order BEFORE any live ball, with zero gaps and zero duplicates.
 */
async function handleConnection(ws, req) {
  const url = new URL(req.url || "/ws", "http://localhost");
  const matchId = (url.searchParams.get("matchId") || "").trim();
  const rawSince = url.searchParams.get("since");
  const since = rawSince === null || rawSince === "" ? 0 : Number(rawSince);

  if (!matchId) {
    ws.close(1008, "matchId query parameter is required");
    return;
  }

  if (!Number.isInteger(since) || since < 0) {
    ws.close(1008, "since must be a non-negative integer");
    return;
  }

  const exists = await Match.exists({ _id: matchId });
  if (!exists) {
    ws.close(1008, `Match not found: ${matchId}`);
    return;
  }

  // Client may have disconnected while waiting on Match.exists
  if (ws.readyState !== WebSocket.OPEN) {
    return;
  }

  const client = {
    ws,
    replaying: true,
    queue: [],
    lastSentSeq: since,
    isAlive: true,
  };

  ws.on("pong", () => {
    client.isAlive = true;
  });

  ws.on("close", () => {
    removeClient(matchId, client);
  });

  ws.on("error", () => {
    removeClient(matchId, client);
  });

  // 1. Register client BEFORE querying MongoDB so live balls emitted mid-query are buffered
  getOrCreateRoom(matchId).add(client);

  try {
    // 2. Replay all missed balls strictly after `since`, ordered ascending by seq
    const missedBalls = await Ball.find({
      matchId,
      seq: { $gt: since },
    })
      .sort({ seq: 1 })
      .lean();

    for (const ballDoc of missedBalls) {
      if (ws.readyState !== WebSocket.OPEN) break;
      const formatted = formatBall(ballDoc);
      safeSend(ws, JSON.stringify({ type: "ball", ...formatted }));
      client.lastSentSeq = formatted.seq;
    }

    // 3. Flush buffered live events, skipping duplicates with seq <= lastSentSeq
    for (const item of client.queue) {
      if (ws.readyState !== WebSocket.OPEN) break;
      if (item.eventObj.type === "ball") {
        if (item.eventObj.seq <= client.lastSentSeq) continue;
        client.lastSentSeq = item.eventObj.seq;
      }
      safeSend(ws, item.payloadStr);
    }

    client.queue = [];
    client.replaying = false;
  } catch (err) {
    console.error(`[WS ${matchId}] replay failed:`, err.message);
    removeClient(matchId, client);
    ws.close(1011, "Failed to replay missed balls");
  }
}

/**
 * Attaches the native WebSocket hub to the existing HTTP server at /ws.
 */
export function initWebSocketHub(httpServer) {
  const wsPath = env.ws.path;
  wss = new WebSocketServer({ server: httpServer, path: wsPath });

  wss.on("connection", (ws, req) => {
    handleConnection(ws, req).catch((err) => {
      console.error("[WS] connection error:", err.message);
      ws.close(1011, "Internal WebSocket error");
    });
  });

  // Clean up dead connections periodically
  heartbeatTimer = setInterval(() => {
    for (const [matchId, room] of rooms.entries()) {
      for (const client of room) {
        if (!client.isAlive) {
          client.ws.terminate();
          removeClient(matchId, client);
          continue;
        }
        client.isAlive = false;
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.ping();
        }
      }
    }
  }, env.ws.heartbeatMs);

  console.log(`WebSocket hub ready at ${wsPath} (heartbeat: ${env.ws.heartbeatMs}ms)`);
}

export function closeWebSocketHub() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (wss) {
    for (const client of wss.clients) {
      client.terminate();
    }
    wss.close();
    wss = null;
  }
  rooms.clear();
}
