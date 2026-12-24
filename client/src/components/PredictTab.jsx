import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Lock, Minus, Plus, Target } from "lucide-react";
import { apiRequest } from "../api/client.js";

const BUCKETS = [
  { id: "0-5", label: "0-5", hint: "Tight over" },
  { id: "6-10", label: "6-10", hint: "Steady flow" },
  { id: "11+", label: "11+", hint: "Big over" },
];

export default function PredictTab({ match, user, onOpenAuth }) {
  const legalBalls = match?.scoreboard?.legalBalls ?? 0;
  const currentInnings = match?.currentInnings ?? 1;
  const oversLimit = match?.oversLimit ?? 20;
  const currentOver = Math.floor(legalBalls / 6) + 1;
  const minUnlockedOver = Math.min(oversLimit, currentOver + (legalBalls === 0 ? 0 : 1));

  const [targetOver, setTargetOver] = useState(minUnlockedOver);
  const [bucket, setBucket] = useState("6-10");
  const [myPredictions, setMyPredictions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    setTargetOver((prev) => (prev < minUnlockedOver ? minUnlockedOver : prev));
  }, [minUnlockedOver]);

  useEffect(() => {
    setTargetOver(minUnlockedOver);
  }, [match?.id]);

  const loadMyPredictions = async () => {
    if (!match || !user) {
      setMyPredictions([]);
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest(`/api/matches/${match.id}/predictions/me`, { auth: true });
      setMyPredictions(data.predictions || []);
    } catch {
      setMyPredictions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMyPredictions();
  }, [match?.id, user?.id, currentOver]);

  const existingPickForTarget = myPredictions.find(
    (p) => p.innings === currentInnings && p.over === targetOver
  );
  const activeLockedPick = myPredictions.find(
    (p) => !p.scored && p.innings === currentInnings && p.over !== targetOver
  );
  const scoredHistory = myPredictions.filter((p) => p.scored);
  const totalPoints = scoredHistory.reduce((sum, p) => sum + (p.points || 0), 0);
  const exactHits = scoredHistory.filter((p) => p.points === 10).length;
  const pendingCount = myPredictions.filter((p) => !p.scored).length;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    setError("");
    setSuccess("");
    setSubmitting(true);
    try {
      const data = await apiRequest(`/api/matches/${match.id}/predictions`, {
        method: "POST",
        auth: true,
        body: {
          innings: currentInnings,
          over: targetOver,
          bucket,
        },
      });
      setSuccess(`Over ${targetOver} locked — your pick: ${data.prediction.bucket}`);
      await loadMyPredictions();
    } catch (err) {
      setError(err.message || "Could not lock prediction");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="panel" aria-label="Predict over runs">
      {user && (
        <div className="predict-stats-strip tabular">
          <div className="stat-tile" style={{ textAlign: "center" }}>
            <span className="stat-tile-label">Points</span>
            <span className="stat-tile-value" style={{ color: "var(--brand)" }}>
              {totalPoints}
            </span>
          </div>
          <div className="stat-tile" style={{ textAlign: "center" }}>
            <span className="stat-tile-label">Exact Hits</span>
            <span className="stat-tile-value">{exactHits}</span>
          </div>
          <div className="stat-tile" style={{ textAlign: "center" }}>
            <span className="stat-tile-label">Pending</span>
            <span className="stat-tile-value">{pendingCount}</span>
          </div>
        </div>
      )}

      <div className="card">
        <div className="predict-head">
          <div>
            <h3 className="card-title" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Target size={16} style={{ color: "var(--brand)" }} />
              Predict Over {targetOver}
            </h3>
            <p className="card-subtitle">
              Innings {currentInnings} • 10 pts exact • 3 pts adjacent bucket • 1 per over
            </p>
          </div>

          <div className="over-stepper" aria-label="Choose upcoming over">
            <button
              type="button"
              className="stepper-btn"
              disabled={targetOver <= minUnlockedOver}
              onClick={() => setTargetOver((o) => Math.max(minUnlockedOver, o - 1))}
              aria-label="Previous over"
            >
              <Minus size={14} />
            </button>
            <span className="stepper-val tabular">Ov {targetOver}</span>
            <button
              type="button"
              className="stepper-btn"
              disabled={targetOver >= oversLimit}
              onClick={() => setTargetOver((o) => Math.min(oversLimit, o + 1))}
              aria-label="Next over"
            >
              <Plus size={14} />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="panel">
          <div className="bucket-grid" role="radiogroup" aria-label="Runs bucket">
            {BUCKETS.map((option) => (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={bucket === option.id}
                disabled={Boolean(existingPickForTarget)}
                className={`bucket-btn ${bucket === option.id ? "selected" : ""}`}
                onClick={() => setBucket(option.id)}
              >
                <span className="bucket-range tabular">{option.label}</span>
                <span className="bucket-hint">{option.hint}</span>
              </button>
            ))}
          </div>

          {error && (
            <div className="alert alert-error" role="alert">
              <AlertCircle size={15} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="alert alert-success" role="status">
              <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
              <span>{success}</span>
            </div>
          )}

          {!user ? (
            <button type="button" className="btn-brand lg" onClick={onOpenAuth}>
              Sign in to Lock Prediction
            </button>
          ) : (
            <button
              type="submit"
              className="btn-brand lg"
              disabled={submitting || Boolean(existingPickForTarget)}
            >
              {existingPickForTarget ? (
                <>
                  <Lock size={15} /> Over {targetOver} Locked
                </>
              ) : submitting ? (
                "Locking..."
              ) : (
                `Lock Prediction (${bucket})`
              )}
            </button>
          )}
        </form>
      </div>

      {(existingPickForTarget || activeLockedPick) && (
        <div className="alert alert-amber alert-split" role="status">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Lock size={14} style={{ flexShrink: 0 }} />
            Over {(existingPickForTarget || activeLockedPick).over} Locked — Your pick:{" "}
            <strong>{(existingPickForTarget || activeLockedPick).bucket}</strong>
          </span>
          <span className="locked-right">Locked</span>
        </div>
      )}

      <div className="section-header">
        <h2>Scored History</h2>
      </div>

      {!user ? (
        <div className="empty-state-card">
          <div className="empty-icon-wrap">
            <Target size={20} />
          </div>
          <p className="empty-title">Sign in to track your predictions</p>
          <p className="muted">Earn 10 points for exact picks and 3 points for the adjacent bucket.</p>
        </div>
      ) : loading && myPredictions.length === 0 ? (
        <div className="skeleton-card">
          <div className="skeleton-lines">
            <div className="skeleton sk-line" />
            <div className="skeleton sk-short" />
          </div>
        </div>
      ) : scoredHistory.length === 0 ? (
        <div className="empty-state-card">
          <p className="empty-title">No scored predictions yet</p>
          <p className="muted">
            Completed overs are scored automatically as soon as the 6th legal ball lands.
          </p>
        </div>
      ) : (
        <div className="history-list-card">
          {scoredHistory.map((pred) => {
            const pillClass =
              pred.points === 10 ? "pts-10" : pred.points === 3 ? "pts-3" : "pts-0";
            return (
              <div key={pred.id} className="history-row">
                <div>
                  <p className="history-title tabular">
                    Over {pred.over} • Pick: {pred.bucket}
                  </p>
                  <p className="history-sub tabular">Actual: {pred.actualRuns} runs</p>
                </div>
                <span className={`points-pill tabular ${pillClass}`}>
                  {pred.points > 0 ? `+${pred.points} pts` : "0 pts"}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
