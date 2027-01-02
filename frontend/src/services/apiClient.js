// Public API client for BriefReady.
// Calls ONLY /api/* endpoints on the Node.js gateway — never the Python AI service.

// Each /api/analyze or /api/reply-update request performs two sequential
// internal AI calls (default 15s timeout per hop on the server), so keep the
// browser timeout above the combined server budget.
const DEFAULT_BASE_URL = import.meta.env.DEV ? "/api" : "http://localhost:3001/api";
const DEFAULT_TIMEOUT_MS = 35000;

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || DEFAULT_BASE_URL
).replace(/\/+$/, "");

export class ApiClientError extends Error {
  constructor(code, message, status = 0) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
  }
}

async function fetchJson(path, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timerId = window.setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
    });
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new ApiClientError(
        "AI_TIMEOUT",
        "The request timed out. Please try again or switch to Offline Demo Mode.",
        504
      );
    }
    throw new ApiClientError(
      "AI_UNAVAILABLE",
      "Could not reach the BriefReady server. Make sure the Node.js backend is running on " +
        API_BASE_URL +
        ", or use Offline Demo Mode.",
      0
    );
  } finally {
    window.clearTimeout(timerId);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const apiErr = data?.error;
    if (apiErr && typeof apiErr.code === "string" && typeof apiErr.message === "string") {
      throw new ApiClientError(apiErr.code, apiErr.message, response.status);
    }
    throw new ApiClientError(
      "INTERNAL_ERROR",
      `Request failed with status ${response.status}.`,
      response.status
    );
  }

  if (!data || typeof data !== "object") {
    throw new ApiClientError(
      "AI_INVALID_OUTPUT",
      "Server returned an empty or invalid JSON response.",
      502
    );
  }

  return data;
}

export async function checkHealth() {
  return fetchJson("/health", { method: "GET" }, 5000);
}

export async function analyzeRequest(text) {
  return fetchJson("/analyze", {
    method: "POST",
    body: JSON.stringify({ text }),
  });
}

export async function submitReplyUpdate({ originalText, currentBrief, replyText }) {
  return fetchJson("/reply-update", {
    method: "POST",
    body: JSON.stringify({
      original_text: originalText,
      current_brief: currentBrief,
      reply_text: replyText,
    }),
  });
}

export function getFriendlyErrorHint(code) {
  switch (code) {
    case "EMPTY_INPUT":
      return "Paste a client request message before analyzing.";
    case "INPUT_TOO_LONG":
      return "Trim the message to 5,000 characters or fewer.";
    case "RATE_LIMITED":
      return "Too many requests right now. Wait a moment and try again.";
    case "AI_INVALID_OUTPUT":
      return "The AI returned an invalid format even after retry. Your text is preserved — please retry.";
    case "AI_TIMEOUT":
      return "The analysis took too long. Your text is preserved — retry or try Offline Demo Mode.";
    case "AI_UNAVAILABLE":
      return "The server or AI service is unreachable. Your text is preserved — try Offline Demo Mode to explore the UI.";
    case "INVALID_REQUEST":
      return "The request payload was rejected by the server schema validator.";
    default:
      return "An unexpected error occurred. Your text is preserved.";
  }
}
