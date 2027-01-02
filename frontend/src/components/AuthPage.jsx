import { useState } from "react";
import {
  getFriendlyAuthError,
  isFirebaseConfigured,
  registerWithEmail,
  signInWithEmail,
  signInWithGoogle,
} from "../services/firebase";

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.94-2.91l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29a7.18 7.18 0 0 1 0-4.58v-3.1H1.28a12 12 0 0 0 0 10.78l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"
      />
    </svg>
  );
}

export function AuthPage({ mode = "login", onNavigate, onAuthSuccess }) {
  const isRegister = mode === "register";

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const switchMode = (nextMode) => {
    setError("");
    setPassword("");
    setConfirmPassword("");
    onNavigate(nextMode === "register" ? "/register" : "/login");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!isFirebaseConfigured) {
      setError(
        "Firebase is not configured yet. Add VITE_FIREBASE_* variables to frontend/.env to enable auth."
      );
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("Please enter your email address.");
      return;
    }
    if (isRegister && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (!isRegister && !password) {
      setError("Please enter your password.");
      return;
    }
    if (isRegister && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const user = isRegister
        ? await registerWithEmail(cleanEmail, password, displayName)
        : await signInWithEmail(cleanEmail, password);
      onAuthSuccess(user);
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError("");
    if (!isFirebaseConfigured) {
      setError(
        "Firebase is not configured yet. Add VITE_FIREBASE_* variables to frontend/.env to enable Google sign-in."
      );
      return;
    }

    setSubmitting(true);
    try {
      const user = await signInWithGoogle();
      onAuthSuccess(user);
    } catch (err) {
      setError(getFriendlyAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <header className="auth-topbar">
        <div className="auth-topbar-inner">
          <button
            type="button"
            className="auth-brand"
            onClick={() => onNavigate("/")}
            aria-label="BriefReady home"
          >
            BriefReady
          </button>

          <nav className="auth-topbar-actions" aria-label="Authentication navigation">
            <button
              type="button"
              className="auth-pill auth-pill-outline"
              onClick={() => onNavigate("/")}
            >
              Home
            </button>
            <button
              type="button"
              className={`auth-pill ${!isRegister ? "auth-pill-dark" : "auth-pill-outline"}`}
              onClick={() => switchMode("login")}
              aria-current={!isRegister ? "page" : undefined}
            >
              Sign in
            </button>
          </nav>
        </div>
      </header>

      <main className="auth-main">
        <section
          className="auth-card"
          aria-labelledby="auth-card-title"
        >
          <h1 id="auth-card-title" className="auth-title">
            {isRegister ? "Create account" : "Sign in"}
          </h1>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {isRegister && (
              <div className="auth-field">
                <label htmlFor="auth-name" className="auth-label">
                  Full name
                </label>
                <input
                  id="auth-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  className="auth-input"
                  placeholder="Your name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  disabled={submitting}
                />
              </div>
            )}

            <div className="auth-field">
              <label htmlFor="auth-email" className="auth-label">
                Email
              </label>
              <input
                id="auth-email"
                name="email"
                type="email"
                autoComplete="email"
                className="auth-input"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
                required
              />
            </div>

            <div className="auth-field">
              <div className="auth-label-row">
                <label htmlFor="auth-password" className="auth-label">
                  Password
                </label>
                <button
                  type="button"
                  className="auth-toggle-pw"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              <input
                id="auth-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete={isRegister ? "new-password" : "current-password"}
                className="auth-input"
                placeholder={isRegister ? "At least 6 characters" : ""}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                required
              />
            </div>

            {isRegister && (
              <div className="auth-field">
                <label htmlFor="auth-confirm-password" className="auth-label">
                  Confirm password
                </label>
                <input
                  id="auth-confirm-password"
                  name="confirmPassword"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  className="auth-input"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={submitting}
                  required
                />
              </div>
            )}

            {!isFirebaseConfigured && (
              <p className="auth-helper" role="note">
                Firebase config not set yet. Add <code>VITE_FIREBASE_*</code>{" "}
                values in <code>frontend/.env</code> to enable sign-in.
              </p>
            )}

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="auth-submit"
              disabled={submitting || !isFirebaseConfigured}
            >
              {submitting
                ? isRegister
                  ? "Creating account…"
                  : "Signing in…"
                : isRegister
                  ? "Create account"
                  : "Sign in"}
            </button>
          </form>

          <div className="auth-divider" role="presentation">
            <span>or</span>
          </div>

          <button
            type="button"
            className="auth-google-btn"
            onClick={handleGoogleSignIn}
            disabled={submitting || !isFirebaseConfigured}
          >
            <GoogleMark />
            <span>Continue with Google</span>
          </button>

          <p className="auth-switch">
            {isRegister ? (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  className="auth-link"
                  onClick={() => switchMode("login")}
                >
                  Sign in
                </button>
              </>
            ) : (
              <>
                Don&apos;t have an account?{" "}
                <button
                  type="button"
                  className="auth-link"
                  onClick={() => switchMode("register")}
                >
                  Create account
                </button>
              </>
            )}
          </p>
        </section>
      </main>
    </div>
  );
}
