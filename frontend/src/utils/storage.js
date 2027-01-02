const STORAGE_KEY = "briefready_workspace_v1";
const THEME_KEY = "briefready_theme_v1";

export function loadWorkspaceState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (!Array.isArray(parsed.items) || typeof parsed.originalText !== "string") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveWorkspaceState(state) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or private browsing storage failures.
  }
}

export function clearWorkspaceState() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export function loadTheme() {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Ignore storage failures.
  }
  return "light";
}

export function saveTheme(theme) {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage failures.
  }
}
