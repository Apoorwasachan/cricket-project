import { useEffect, useRef, useState } from "react";

const WS_PATH = import.meta.env.VITE_WS_PATH || "/ws";
const WS_RETRY_BASE_MS = Number(import.meta.env.VITE_WS_RETRY_BASE_MS) || 1500;
const WS_RETRY_MAX_MS = Number(import.meta.env.VITE_WS_RETRY_MAX_MS) || 10000;

function buildWsUrl(matchId, since) {
  const configuredBase = (import.meta.env.VITE_WS_BASE_URL || "").replace(/\/$/, "");
  const path = WS_PATH.startsWith("/") ? WS_PATH : `/${WS_PATH}`;
  const query = `matchId=${encodeURIComponent(matchId)}&since=${since}`;
  if (configuredBase) {
    return `${configuredBase}${path}?${query}`;
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}${path}?${query}`;
}

/**
 * Connects to <WS_PATH>?matchId=<id>&since=<lastSeq> using .env configuration.
 * Automatically tracks lastSeq and reconnects with exponential backoff
 * so a fan who loses network receives every missed ball in order.
 */
export function useMatchSocket(matchId, { onBall, onCommentary, onChat, onLeaderboard, onMatch, onInningsSummary }) {
  const [connectionState, setConnectionState] = useState("connecting");
  const lastSeqRef = useRef(0);
  const handlersRef = useRef({ onBall, onCommentary, onChat, onLeaderboard, onMatch, onInningsSummary });

  handlersRef.current = { onBall, onCommentary, onChat, onLeaderboard, onMatch, onInningsSummary };

  const setLastSeq = (seq) => {
    if (Number.isInteger(seq) && seq > lastSeqRef.current) {
      lastSeqRef.current = seq;
    }
  };

  useEffect(() => {
    if (!matchId) return;

    lastSeqRef.current = 0;
    let closedByUser = false;
    let socket = null;
    let connectTimer = null;
    let retryTimer = null;
    let attempt = 0;

    const scheduleReconnect = () => {
      if (closedByUser) return;
      setConnectionState("reconnecting");
      const delay = Math.min(WS_RETRY_MAX_MS, WS_RETRY_BASE_MS * 2 ** attempt);
      attempt += 1;
      retryTimer = setTimeout(connect, delay);
    };

    const connect = () => {
      if (closedByUser) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setConnectionState("reconnecting");
        return;
      }

      setConnectionState(attempt === 0 ? "connecting" : "reconnecting");

      const url = buildWsUrl(matchId, lastSeqRef.current);
      const ws = new WebSocket(url);
      socket = ws;

      ws.onopen = () => {
        if (closedByUser) {
          ws.close();
          return;
        }
        attempt = 0;
        setConnectionState("live");
      };

      ws.onmessage = (event) => {
        if (closedByUser) return;
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === "ball") {
            setLastSeq(msg.seq);
            handlersRef.current.onBall?.(msg);
          } else if (msg.type === "commentary") {
            handlersRef.current.onCommentary?.(msg);
          } else if (msg.type === "chat") {
            handlersRef.current.onChat?.(msg.message);
          } else if (msg.type === "leaderboard") {
            handlersRef.current.onLeaderboard?.(msg.leaderboard);
          } else if (msg.type === "match") {
            handlersRef.current.onMatch?.(msg.match);
          } else if (msg.type === "innings_summary") {
            handlersRef.current.onInningsSummary?.(msg.summary);
          }
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (closedByUser) return;
        scheduleReconnect();
      };

      ws.onerror = () => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.close();
        }
      };
    };

    const handleOnline = () => {
      if (closedByUser) return;
      if (retryTimer) clearTimeout(retryTimer);
      attempt = 0;
      connect();
    };

    window.addEventListener("online", handleOnline);
    connectTimer = setTimeout(connect, 0);

    return () => {
      closedByUser = true;
      window.removeEventListener("online", handleOnline);
      if (connectTimer) clearTimeout(connectTimer);
      if (retryTimer) clearTimeout(retryTimer);
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.close();
      }
    };
  }, [matchId]);

  return { connectionState, setLastSeq };
}
