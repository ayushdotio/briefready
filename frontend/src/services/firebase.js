// Firebase Authentication setup (Web SDK v9+ modular API).
// Public VITE_FIREBASE_* config only — never place service-account keys here.
// Gracefully degrades to unconfigured state if env vars are not set yet so the
// default zero-login BriefReady workspace always runs without crashing.

import { initializeApp, getApps } from "firebase/app";
import { getAnalytics, isSupported as isAnalyticsSupported } from "firebase/analytics";
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from "firebase/auth";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || "",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || "",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || "",
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || "",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || undefined,
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || undefined,
  measurementId:
    import.meta.env.VITE_FIREBASE_MEASUREMENT_ID?.trim() || undefined,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

const app = isFirebaseConfigured
  ? getApps().length > 0
    ? getApps()[0]
    : initializeApp(firebaseConfig)
  : null;

export const auth = app ? getAuth(app) : null;

// Initialize Analytics only in supported browser environments when measurementId is set.
export let analytics = null;
if (app && firebaseConfig.measurementId && typeof window !== "undefined") {
  isAnalyticsSupported()
    .then((supported) => {
      if (supported) {
        analytics = getAnalytics(app);
      }
    })
    .catch(() => {
      // Ignore analytics init failures (e.g. blocked by ad-blocker or private browsing)
    });
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

const FRIENDLY_ERRORS = {
  "auth/invalid-credential": "Incorrect email or password.",
  "auth/user-not-found": "No account found for this email.",
  "auth/wrong-password": "Incorrect email or password.",
  "auth/invalid-email": "Please enter a valid email address.",
  "auth/email-already-in-use": "An account with this email already exists.",
  "auth/weak-password": "Password must be at least 6 characters.",
  "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
  "auth/network-request-failed": "Network error. Check your connection and try again.",
  "auth/popup-closed-by-user": "Sign-in popup was closed before completing.",
  "auth/cancelled-popup-request": "Sign-in popup was cancelled.",
  "auth/unauthorized-domain":
    "This domain is not authorized in Firebase Console (Authentication → Settings → Authorized domains).",
  "auth/operation-not-allowed":
    "This sign-in method is not enabled in your Firebase project yet.",
};

export function getFriendlyAuthError(err) {
  if (!err) return "Authentication failed. Please try again.";
  return (
    FRIENDLY_ERRORS[err.code] ||
    err.message ||
    "Authentication failed. Please try again."
  );
}

function assertConfigured() {
  if (!auth) {
    const err = new Error(
      "Firebase is not configured yet. Add VITE_FIREBASE_* values in frontend/.env."
    );
    err.code = "auth/not-configured";
    throw err;
  }
}

export async function signInWithEmail(email, password) {
  assertConfigured();
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function registerWithEmail(email, password, displayName = "") {
  assertConfigured();
  const credential = await createUserWithEmailAndPassword(
    auth,
    email.trim(),
    password
  );
  const cleanName = displayName.trim();
  if (cleanName) {
    await updateProfile(credential.user, { displayName: cleanName });
    // Return updated user snapshot so UI sees displayName immediately
    return { ...credential.user, displayName: cleanName };
  }
  return credential.user;
}

export async function signInWithGoogle() {
  assertConfigured();
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signOutUser() {
  if (!auth) return;
  await signOut(auth);
}

export function subscribeToAuth(callback) {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}
