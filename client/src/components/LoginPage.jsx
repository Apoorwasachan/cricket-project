import { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  Sparkles,
  Sun,
  Target,
  User as UserIcon,
} from "lucide-react";
import { apiRequest, saveAuthSession } from "../api/client.js";
import TeamCrest from "./TeamCrest.jsx";

export default function LoginPage({ match, theme, onToggleTheme, onSuccess, onBack }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [googleReady, setGoogleReady] = useState(false);
  const googleBtnRef = useRef(null);
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";

  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) return;

    let cancelled = false;
    const renderGoogleButton = () => {
      if (cancelled || !window.google?.accounts?.id || !googleBtnRef.current) return false;
      const containerWidth = googleBtnRef.current.parentElement?.offsetWidth || 360;
      const btnWidth = Math.max(240, Math.min(384, containerWidth));

      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (response) => {
          if (!response?.credential) return;
          setError("");
          setSubmitting(true);
          try {
            const data = await apiRequest("/api/auth/google", {
              method: "POST",
              body: { credential: response.credential },
            });
            saveAuthSession(data.token, data.user);
            onSuccess?.(data.user);
          } catch (err) {
            setError(err.message || "Google sign-in failed");
          } finally {
            setSubmitting(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: "outline",
        size: "large",
        shape: "pill",
        text: "continue_with",
        logo_alignment: "center",
        width: btnWidth,
      });
      setGoogleReady(true);
      return true;
    };

    if (!renderGoogleButton()) {
      const timer = setInterval(() => {
        if (renderGoogleButton()) {
          clearInterval(timer);
        }
      }, 200);
      return () => {
        cancelled = true;
        clearInterval(timer);
      };
    }

    return () => {
      cancelled = true;
    };
  }, [googleClientId, theme, onSuccess]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/signup";
      const payload =
        mode === "login" ? { email, password } : { name, email, password };
      const data = await apiRequest(endpoint, { method: "POST", body: payload });
      saveAuthSession(data.token, data.user);
      onSuccess?.(data.user);
    } catch (err) {
      setError(err.message || "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <header className="login-topbar">
        <button type="button" className="btn-soft" onClick={onBack}>
          <ArrowLeft size={15} />
          <span>Back to Match Centre</span>
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
          title={theme === "light" ? "Dark Mode" : "Light Mode"}
        >
          {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
        </button>
      </header>

      <main className="login-shell">
        <section className="login-showcase" aria-label="Krikbuzz Live highlights">
          <div className="login-brand-row">
            <span className="brand-icon" aria-hidden="true">K</span>
            <div>
              <span className="brand-title">Krikbuzz Live</span>
              <span className="brand-sub" style={{ display: "block" }}>
                Broadcast Match Centre
              </span>
            </div>
          </div>

          <div className="login-hero-copy">
            <span className="live-pill online" style={{ width: "fit-content" }}>
              <span className="live-pill-dot" />
              REAL-TIME MATCH ACCESS
            </span>
            <h1 className="login-headline">
              Every delivery live. Every over in play.
            </h1>
            <p className="muted" style={{ fontSize: "0.94rem", lineHeight: 1.6 }}>
              Join fans watching ball-by-ball action, lock over-by-over run predictions,
              climb the live leaderboard, and chat in real time.
            </p>
          </div>

          {match && (
            <div className="login-match-preview">
              <div className="login-match-teams">
                <TeamCrest code={match.teamA} variant="primary" size={34} />
                <strong className="tabular">{match.title}</strong>
                <TeamCrest code={match.teamB} variant="secondary" size={34} />
              </div>
              <span className="tabular login-match-score">
                {match.battingTeam} {match.scoreboard?.runs ?? 0}/{match.scoreboard?.wickets ?? 0}{" "}
                <span className="muted">({match.scoreboard?.overs ?? "0.0"} ov)</span>
              </span>
            </div>
          )}

          <ul className="login-feature-list">
            <li>
              <span className="login-feature-icon" aria-hidden="true">
                <Activity size={16} />
              </span>
              <div>
                <strong>Sub-second WebSocket feed</strong>
                <p className="muted">Automatic reconnect replay so you never miss a ball.</p>
              </div>
            </li>
            <li>
              <span className="login-feature-icon" aria-hidden="true">
                <Target size={16} />
              </span>
              <div>
                <strong>Over-by-over predictions</strong>
                <p className="muted">10 pts for exact bucket, 3 pts adjacent, live standings.</p>
              </div>
            </li>
            <li>
              <span className="login-feature-icon" aria-hidden="true">
                <Sparkles size={16} />
              </span>
              <div>
                <strong>AI commentary &amp; moderated chat</strong>
                <p className="muted">Grounded match stats Q&amp;A and clean fan chat.</p>
              </div>
            </li>
          </ul>
        </section>

        <section className="login-card-panel" aria-label="Account sign in">
          <div className="login-card">
            <div className="login-card-header">
              <h2>{mode === "login" ? "Sign in to your account" : "Create your fan account"}</h2>
              <p className="muted">
                {mode === "login"
                  ? "Enter your credentials to access predictions and fan chat."
                  : "Sign up in seconds to lock predictions and join the leaderboard."}
              </p>
            </div>

            <div className="mode-toggle" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "login"}
                className={mode === "login" ? "active" : ""}
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signup"}
                className={mode === "signup" ? "active" : ""}
                onClick={() => {
                  setMode("signup");
                  setError("");
                }}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="auth-form">
              {mode === "signup" && (
                <label className="field">
                  <span>Full Name</span>
                  <div className="input-icon-wrap">
                    <UserIcon size={16} className="input-lead-icon" aria-hidden="true" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Virat Fan"
                      autoComplete="name"
                    />
                  </div>
                </label>
              )}

              <label className="field">
                <span>Email Address</span>
                <div className="input-icon-wrap">
                  <Mail size={16} className="input-lead-icon" aria-hidden="true" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                  />
                </div>
              </label>

              <label className="field">
                <span>Password</span>
                <div className="password-wrap input-icon-wrap">
                  <Lock size={16} className="input-lead-icon" aria-hidden="true" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>

              {error && (
                <div className="alert alert-error" role="alert">
                  <AlertCircle size={15} style={{ flexShrink: 0 }} />
                  <span>{error}</span>
                </div>
              )}

              <button type="submit" className="btn-brand lg" disabled={submitting}>
                {submitting
                  ? "Please wait..."
                  : mode === "login"
                    ? "Sign In to Match Centre"
                    : "Create Fan Account"}
              </button>
            </form>

            {googleClientId && (
              <div className="google-auth-section">
                <div className="auth-divider" role="separator">
                  <span>or continue instantly</span>
                </div>
                <div className={`google-btn-shell ${googleReady ? "ready" : "loading"}`}>
                  {!googleReady && <div className="skeleton google-btn-skeleton" aria-hidden="true" />}
                  <div className="google-btn-wrap" ref={googleBtnRef} />
                </div>
                <p className="google-auth-note">
                  One-tap fan access with your verified Google account.
                </p>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
