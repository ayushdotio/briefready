import { useState } from "react";
import {
  BrandLogoIcon,
  MoonIcon,
  SunIcon,
  TrashIcon,
} from "./Icons";

export function Header({
  healthStatus,
  onRecheckHealth,
  demoMode,
  onToggleDemoMode,
  theme,
  onToggleTheme,
  hasBrief,
  onClearBrief,
  onGoHome,
  user,
  onOpenAuth,
  onSignOut,
}) {
  const [confirmClear, setConfirmClear] = useState(false);

  const handleConfirmClear = () => {
    setConfirmClear(false);
    onClearBrief();
  };

  let statusLabel = "Checking API…";
  let statusClass = "status-checking";
  if (demoMode) {
    statusLabel = "Offline Demo Mode";
    statusClass = "status-demo";
  } else if (healthStatus === "ok") {
    statusLabel = "API Connected";
    statusClass = "status-online";
  } else if (healthStatus === "no_model") {
    statusLabel = "API Ready (No LLM Key)";
    statusClass = "status-warn";
  } else if (healthStatus === "offline") {
    statusLabel = "API Offline";
    statusClass = "status-offline";
  }

  return (
    <header className="app-header">
      <div className="app-header-inner">
        <button
          type="button"
          className="brand-btn"
          onClick={onGoHome}
          aria-label="BriefReady home"
        >
          <span className="brand-mark">
            <BrandLogoIcon size={28} />
          </span>
          <span className="brand-text">
            <span className="brand-name">BriefReady</span>
            <span className="brand-tagline">No Proof, No Confirm</span>
          </span>
        </button>

        <div className="header-actions">
          <button
            type="button"
            className={`api-pill api-pill-btn ${statusClass}`}
            role="status"
            aria-live="polite"
            onClick={demoMode ? undefined : onRecheckHealth}
            title={
              demoMode
                ? "Using offline contract sample data"
                : "Click to re-check backend /api/health connection"
            }
          >
            <span className="api-dot" aria-hidden="true" />
            <span>{statusLabel}</span>
          </button>

          <button
            type="button"
            className={`btn btn-sm ${demoMode ? "btn-demo-active" : "btn-ghost"}`}
            onClick={onToggleDemoMode}
            title="Switch between live backend API and offline contract sample data"
          >
            {demoMode ? "Demo: ON" : "Demo Mode"}
          </button>

          <button
            type="button"
            className="btn btn-icon btn-ghost"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            title={theme === "dark" ? "Light theme" : "Dark theme"}
          >
            {theme === "dark" ? <SunIcon size={17} /> : <MoonIcon size={17} />}
          </button>

          {hasBrief && !confirmClear && (
            <button
              type="button"
              className="btn btn-sm btn-danger-ghost"
              onClick={() => setConfirmClear(true)}
            >
              <TrashIcon size={14} />
              <span>Clear Brief</span>
            </button>
          )}

          {hasBrief && confirmClear && (
            <div className="clear-confirm" role="group" aria-label="Confirm clear brief">
              <span className="clear-confirm-text">Delete brief?</span>
              <button
                type="button"
                className="btn btn-xs btn-danger"
                onClick={handleConfirmClear}
              >
                Delete
              </button>
              <button
                type="button"
                className="btn btn-xs btn-ghost"
                onClick={() => setConfirmClear(false)}
              >
                Cancel
              </button>
            </div>
          )}

          {user ? (
            <div className="header-user" role="group" aria-label="Signed-in account">
              <span
                className="header-user-pill"
                title={user.email || user.displayName || "Signed in"}
              >
                {user.displayName || user.email?.split("@")[0] || "Account"}
              </span>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={onSignOut}
              >
                Sign out
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn-auth-pill"
              onClick={onOpenAuth}
            >
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
