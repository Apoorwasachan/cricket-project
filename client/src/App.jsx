import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  Bell,
  BellOff,
  FileText,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Moon,
  Play,
  RefreshCw,
  Sparkles,
  Sun,
  Target,
  Trophy,
  User as UserIcon,
  WifiOff,
} from "lucide-react";
import { apiRequest, clearAuthSession, getStoredUser } from "./api/client.js";
import { useMatchSocket } from "./hooks/useMatchSocket.js";
import { computeMatchSummary, getInitials } from "./utils/matchStats.js";
import LoginPage from "./components/LoginPage.jsx";
import HomeView from "./components/HomeView.jsx";
import MatchHeroBanner from "./components/MatchHeroBanner.jsx";
import ScorecardView from "./components/ScorecardView.jsx";
import LiveFeedTab from "./components/LiveFeedTab.jsx";
import PredictTab from "./components/PredictTab.jsx";
import LeaderboardTab from "./components/LeaderboardTab.jsx";
import ChatTab from "./components/ChatTab.jsx";
import AskTab from "./components/AskTab.jsx";
import SidebarRail from "./components/SidebarRail.jsx";

const DEFAULT_MATCH_ID = import.meta.env.VITE_DEFAULT_MATCH_ID || "demo";
const THEME_KEY = "krikbuzz_theme";
const OFFLINE_CACHE_KEY = "krikbuzz_offline_scorecard_v1";
const WICKET_ALERTS_KEY = "krikbuzz_wicket_alerts";

const NAV_ITEMS = [
  { id: "home", label: "Overview", icon: LayoutGrid },
  { id: "centre", label: "Live Ball Feed", icon: Activity },
  { id: "scorecard", label: "Full Scorecard", icon: FileText },
  { id: "predict", label: "Predictions", icon: Target },
  { id: "board", label: "Leaderboard", icon: Trophy },
  { id: "ask", label: "Ask Match AI", icon: Sparkles },
  { id: "chat", label: "Fan Chat", icon: MessageSquare },
];

const MOBILE_BOTTOM_NAV = [
  { id: "home", label: "Home", icon: LayoutGrid },
  { id: "centre", label: "Live", icon: Activity },
  { id: "predict", label: "Predict", icon: Target },
  { id: "chat", label: "Chat", icon: MessageSquare },
  { id: "ask", label: "Ask", icon: Sparkles },
];

export default function App() {
  const [matches, setMatches] = useState([]);
  const [matchId, setMatchId] = useState(DEFAULT_MATCH_ID);
  const [activeView, setActiveView] = useState("centre");
  const [user, setUser] = useState(() => getStoredUser());
  const [routePath, setRoutePath] = useState(() =>
    typeof window !== "undefined" ? window.location.pathname : "/"
  );
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) || "dark");
  const [pendingQuestion, setPendingQuestion] = useState("");

  const [balls, setBalls] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [inningsSummary, setInningsSummary] = useState(null);
  const [offlineMode, setOfflineMode] = useState(false);
  const [wicketAlerts, setWicketAlerts] = useState(
    () => localStorage.getItem(WICKET_ALERTS_KEY) === "true"
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [simulating, setSimulating] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    const onPopState = () => {
      setRoutePath(window.location.pathname);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigatePath = useCallback((path) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, "", path);
    }
    setRoutePath(path);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const openLoginPage = useCallback(() => {
    navigatePath("/login");
  }, [navigatePath]);

  const activeMatch = matches.find((m) => m.id === matchId) || null;
  const summary = useMemo(() => computeMatchSummary(balls, activeMatch), [balls, activeMatch]);
  const latestCompletedOver = Math.floor((activeMatch?.scoreboard?.legalBalls ?? 0) / 6);
  const currentNav = NAV_ITEMS.find((n) => n.id === activeView) || NAV_ITEMS[0];

  const loadInitialData = useCallback(async (selectedId) => {
    setLoading(true);
    setError("");
    try {
      const matchesData = await apiRequest("/api/matches");
      const list = matchesData.matches || [];
      setMatches(list);

      const targetId = list.some((m) => m.id === selectedId)
        ? selectedId
        : list[0]?.id || selectedId;

      if (targetId !== selectedId) {
        setMatchId(targetId);
      }

      if (targetId) {
        const [ballsData, boardData, chatData] = await Promise.all([
          apiRequest(`/api/matches/${targetId}/balls?since=0`),
          apiRequest(`/api/matches/${targetId}/leaderboard`),
          apiRequest(`/api/matches/${targetId}/chat?limit=50`),
        ]);
        const sortedNewestFirst = [...(ballsData.balls || [])].sort((a, b) => b.seq - a.seq);
        setBalls(sortedNewestFirst);
        setLeaderboard(boardData.leaderboard || []);
        setChatMessages(chatData.messages || []);
        setOfflineMode(false);
        try {
          localStorage.setItem(
            OFFLINE_CACHE_KEY,
            JSON.stringify({ matches: list, matchId: targetId, balls: sortedNewestFirst.slice(0, 120) })
          );
        } catch {
          // Ignore storage quota errors
        }
        return sortedNewestFirst[0]?.seq || 0;
      }
      return 0;
    } catch {
      try {
        const cached = JSON.parse(localStorage.getItem(OFFLINE_CACHE_KEY) || "null");
        if (cached && Array.isArray(cached.matches) && cached.matches.length > 0) {
          setMatches(cached.matches);
          setBalls(cached.balls || []);
          setOfflineMode(true);
          return 0;
        }
      } catch {
        // Ignore corrupt cache
      }
      setError("Unable to load live match stream. Make sure the backend is running on port 5000.");
      return 0;
    } finally {
      setLoading(false);
    }
  }, []);

  const handleBall = useCallback(
    (ball) => {
      setOfflineMode(false);
      setBalls((prev) => {
        if (prev.some((b) => b.seq === ball.seq)) {
          return prev;
        }
        const next = [ball, ...prev].sort((a, b) => b.seq - a.seq);
        try {
          const cached = JSON.parse(localStorage.getItem(OFFLINE_CACHE_KEY) || "{}");
          localStorage.setItem(
            OFFLINE_CACHE_KEY,
            JSON.stringify({ ...cached, matchId: ball.matchId, balls: next.slice(0, 120) })
          );
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });

      if (
        ball.isWicket &&
        wicketAlerts &&
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      ) {
        try {
          new Notification(`WICKET! ${ball.batter} (${ball.wicketType || "out"})`, {
            body: `${ball.bowler} strikes! Score: ${ball.scoreboard.runs}/${ball.scoreboard.wickets} (${ball.scoreboard.overs} ov)`,
          });
        } catch {
          // Ignore notification errors in restricted contexts
        }
      }

      setMatches((prev) =>
        prev.map((m) =>
          m.id === ball.matchId
            ? {
                ...m,
                lastSeq: Math.max(m.lastSeq || 0, ball.seq),
                scoreboard: ball.scoreboard,
              }
            : m
        )
      );
    },
    [wicketAlerts]
  );

  const handleCommentary = useCallback(({ seq, commentary }) => {
    setBalls((prev) => prev.map((b) => (b.seq === seq ? { ...b, commentary } : b)));
  }, []);

  const handleChat = useCallback((message) => {
    setChatMessages((prev) => {
      if (prev.some((m) => m.id === message.id)) {
        return prev;
      }
      return [...prev, message];
    });
  }, []);

  const handleLeaderboard = useCallback((updated) => {
    setLeaderboard(updated || []);
  }, []);

  const handleMatch = useCallback((updatedMatch) => {
    setMatches((prev) => prev.map((m) => (m.id === updatedMatch.id ? updatedMatch : m)));
  }, []);

  const handleInningsSummary = useCallback((summaryData) => {
    if (summaryData) setInningsSummary(summaryData);
  }, []);

  const { connectionState, setLastSeq } = useMatchSocket(matchId, {
    onBall: handleBall,
    onCommentary: handleCommentary,
    onChat: handleChat,
    onLeaderboard: handleLeaderboard,
    onMatch: handleMatch,
    onInningsSummary: handleInningsSummary,
  });

  useEffect(() => {
    loadInitialData(matchId).then((seq) => {
      if (seq > 0) setLastSeq(seq);
    });
  }, [matchId, loadInitialData]);

  const handleSimulateBall = async () => {
    setSimulating(true);
    setError("");
    try {
      await apiRequest(`/api/matches/${matchId}/simulate`, {
        method: "POST",
        auth: true,
        body: {},
      });
    } catch (err) {
      setError(err.message || "Could not simulate ball.");
    } finally {
      setSimulating(false);
    }
  };

  const handleToggleWicketAlerts = async () => {
    if (!wicketAlerts && typeof Notification !== "undefined" && Notification.permission === "default") {
      try {
        await Notification.requestPermission();
      } catch {
        // Ignore permission prompt failure
      }
    }
    setWicketAlerts((prev) => {
      const next = !prev;
      localStorage.setItem(WICKET_ALERTS_KEY, String(next));
      return next;
    });
  };

  const handleLogout = () => {
    clearAuthSession();
    setUser(null);
  };

  const handleQuickAsk = (question) => {
    setPendingQuestion(question);
    setActiveView("ask");
  };

  const handleNavigate = (view) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const firstName = user?.name ? user.name.trim().split(/\s+/)[0] : "";

  const getBadgeCount = (id) => {
    if (id === "centre" && balls.length > 0) return balls.length;
    if (id === "chat" && chatMessages.length > 0) return chatMessages.length;
    if (id === "board" && leaderboard.length > 0) return leaderboard.length;
    return null;
  };

  if (routePath === "/login") {
    return (
      <LoginPage
        match={activeMatch}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === "light" ? "dark" : "light"))}
        onBack={() => navigatePath("/")}
        onSuccess={(loggedInUser) => {
          setUser(loggedInUser);
          navigatePath("/");
        }}
      />
    );
  }

  return (
    <div className="app-layout">
      {/* Desktop Left Navigation Sidebar */}
      <aside className="app-sidebar" aria-label="Primary sidebar">
        <div className="sidebar-top">
          <button
            type="button"
            className="brand-btn"
            onClick={() => handleNavigate("centre")}
          >
            <span className="brand-icon" aria-hidden="true">K</span>
            <span className="brand-text-wrap">
              <span className="brand-title">Krikbuzz</span>
              <span className="brand-sub">Match Centre</span>
            </span>
          </button>

          <nav className="side-nav-list" aria-label="Sidebar navigation">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const count = getBadgeCount(id);
              return (
                <button
                  key={id}
                  type="button"
                  className={`side-nav-item ${activeView === id ? "active" : ""}`}
                  onClick={() => handleNavigate(id)}
                  aria-current={activeView === id ? "page" : undefined}
                >
                  <span className="side-nav-left">
                    <Icon size={17} />
                    <span>{label}</span>
                  </span>
                  {count !== null && (
                    <span className="nav-count-pill tabular">{count}</span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="sidebar-bottom">
          {activeMatch && (
            <div className="sidebar-score-mini">
              <span className="eyebrow">{activeMatch.title}</span>
              <strong className="tabular" style={{ fontSize: "1.05rem" }}>
                {activeMatch.battingTeam} {summary.active.runs}/{summary.active.wickets}
              </strong>
              <span className="muted tabular" style={{ fontSize: "0.74rem" }}>
                {summary.active.overs} ov • CRR {summary.active.runRate}
              </span>
            </div>
          )}

          <button
            type="button"
            className="btn-soft"
            style={{ width: "100%", justifyContent: "center" }}
            onClick={() => setTheme((prev) => (prev === "light" ? "dark" : "light"))}
          >
            {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
            <span>{theme === "light" ? "Soft Dark Mode" : "Light Mode"}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="app-body">
        <header className="content-header">
          <div className="content-header-inner">
            <div className="header-left">
              <button
                type="button"
                className="brand-btn mobile-brand"
                onClick={() => handleNavigate("home")}
                aria-label="Krikbuzz Live home"
              >
                <span className="brand-icon" style={{ width: 32, height: 32, fontSize: "0.92rem" }}>
                  K
                </span>
                <span className="brand-title">Krikbuzz</span>
              </button>

              <h1 className="header-page-title">{currentNav.label}</h1>

              <span className={`live-pill ${connectionState === "live" ? "online" : "offline"}`}>
                <span className="live-pill-dot" />
                {connectionState === "live" ? "LIVE" : "RECONNECTING"}
              </span>
            </div>

            <div className="header-actions">
              {matches.length > 1 && (
                <select
                  className="match-select hide-xs"
                  value={matchId}
                  onChange={(e) => setMatchId(e.target.value)}
                  aria-label="Select match"
                >
                  {matches.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title} • {m.id}
                    </option>
                  ))}
                </select>
              )}

              {user?.role === "admin" && (
                <button
                  type="button"
                  className="btn-soft"
                  onClick={handleSimulateBall}
                  disabled={simulating}
                  title="Admin: simulate next ball"
                >
                  <Play size={13} />
                  <span className="hide-xs">{simulating ? "..." : "Simulate"}</span>
                </button>
              )}

              <button
                type="button"
                className="icon-btn"
                onClick={handleToggleWicketAlerts}
                aria-label={wicketAlerts ? "Disable wicket notifications" : "Enable wicket notifications"}
                title={wicketAlerts ? "Wicket alerts on" : "Wicket alerts off"}
              >
                {wicketAlerts ? <Bell size={16} /> : <BellOff size={16} />}
              </button>

              <button
                type="button"
                className="icon-btn mobile-brand"
                onClick={() => setTheme((prev) => (prev === "light" ? "dark" : "light"))}
                aria-label={theme === "light" ? "Switch to soft dark mode" : "Switch to light mode"}
              >
                {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
              </button>

              {user ? (
                <>
                  <span className="user-pill hide-xs" title={`${user.name} (${user.role})`}>
                    {user.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt={user.name}
                        className="avatar-img sm"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="avatar-circle sm" aria-hidden="true">
                        {getInitials(user.name)}
                      </span>
                    )}
                    <span>{firstName}</span>
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={handleLogout}
                    aria-label="Log out"
                    title="Log out"
                  >
                    <LogOut size={16} />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn-brand"
                  onClick={openLoginPage}
                >
                  <UserIcon size={15} />
                  <span>Sign in</span>
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="page-wrap">
          {/* Mobile horizontal quick-nav for all views */}
          <div className="mobile-pill-nav" role="navigation" aria-label="Quick views">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className={`pill-nav-btn ${activeView === id ? "active" : ""}`}
                onClick={() => handleNavigate(id)}
              >
                <Icon size={13} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {offlineMode && (
            <div className="alert alert-amber alert-split" role="status">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <WifiOff size={16} style={{ flexShrink: 0 }} />
                Offline mode: showing cached scorecard &amp; deliveries.
              </span>
              <button
                type="button"
                className="btn-retry"
                onClick={() => loadInitialData(matchId)}
              >
                <RefreshCw size={14} />
                Reconnect
              </button>
            </div>
          )}

          {error && (
            <div className="alert alert-error alert-split" role="alert">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                {error}
              </span>
              <button
                type="button"
                className="btn-retry"
                onClick={() => loadInitialData(matchId)}
              >
                <RefreshCw size={14} />
                Retry
              </button>
            </div>
          )}

          {activeView === "home" ? (
            <HomeView
              match={activeMatch}
              summary={summary}
              balls={balls}
              leaderboard={leaderboard}
              connectionState={connectionState}
              user={user}
              onNavigate={handleNavigate}
              onQuickAsk={handleQuickAsk}
              onOpenAuth={openLoginPage}
            />
          ) : (
            <>
              <MatchHeroBanner
                match={activeMatch}
                summary={summary}
                connectionState={connectionState}
                showCreases={activeView === "centre"}
              />

              <div className="workspace-grid">
                <div className="workspace-main">
                  {activeView === "centre" && (
                    <LiveFeedTab
                      balls={balls}
                      loading={loading}
                      summary={summary}
                      inningsSummary={inningsSummary}
                    />
                  )}
                  {activeView === "scorecard" && (
                    <ScorecardView match={activeMatch} summary={summary} />
                  )}
                  {activeView === "predict" && (
                    <PredictTab
                      match={activeMatch}
                      user={user}
                      onOpenAuth={openLoginPage}
                    />
                  )}
                  {activeView === "board" && (
                    <LeaderboardTab
                      leaderboard={leaderboard}
                      loading={loading}
                      currentUserId={user?.id}
                      latestCompletedOver={latestCompletedOver}
                    />
                  )}
                  {activeView === "ask" && (
                    <AskTab
                      matchId={matchId}
                      pendingQuestion={pendingQuestion}
                      onClearPendingQuestion={() => setPendingQuestion("")}
                    />
                  )}
                  {activeView === "chat" && (
                    <ChatTab
                      matchId={matchId}
                      messages={chatMessages}
                      loading={loading}
                      user={user}
                      onOpenAuth={openLoginPage}
                    />
                  )}
                </div>

                <SidebarRail
                  activeView={activeView}
                  match={activeMatch}
                  user={user}
                  chatMessages={chatMessages}
                  leaderboard={leaderboard}
                  onNavigate={handleNavigate}
                  onOpenAuth={openLoginPage}
                />
              </div>
            </>
          )}
        </main>
      </div>

      {/* Mobile Floating Pill Bottom Nav */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {MOBILE_BOTTOM_NAV.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`bottom-tab-btn ${activeView === id ? "active" : ""}`}
            onClick={() => handleNavigate(id)}
            aria-current={activeView === id ? "page" : undefined}
          >
            <Icon size={17} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
