import {
  validateInternalContradictionsResponse,
  validateInternalExtractResponse,
  validateInternalReplyExtractResponse,
} from "../config/validator.js";
import { AppError } from "../middleware/errors.js";

const DEFAULT_TIMEOUT_MS = 15000;

function isTimeoutError(err) {
  return err?.name === "TimeoutError" || err?.name === "AbortError";
}

/**
 * Creates a client for the internal Python AI service.
 * Uses built-in fetch, AbortSignal.timeout, and the X-Internal-Secret header.
 * Never logs masked text, response payloads, or secrets.
 */
export function createAiClient({
  baseUrl,
  secret,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const normalizedBaseUrl = (baseUrl || "").replace(/\/+$/, "");

  async function postInternal(path, payload, validateResponse) {
    if (!normalizedBaseUrl) {
      throw new AppError(503, "AI_UNAVAILABLE", "AI service URL is not configured.");
    }

    let response;
    try {
      response = await fetch(`${normalizedBaseUrl}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Internal-Secret": secret || "",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      if (isTimeoutError(err)) {
        throw new AppError(504, "AI_TIMEOUT", "AI service request timed out.");
      }
      throw new AppError(503, "AI_UNAVAILABLE", "AI service is unavailable.");
    }

    if (!response.ok) {
      if (response.status === 502) {
        throw new AppError(
          502,
          "AI_INVALID_OUTPUT",
          "AI service returned invalid output."
        );
      }
      throw new AppError(503, "AI_UNAVAILABLE", "AI service is unavailable.");
    }

    let data;
    try {
      data = await response.json();
    } catch {
      throw new AppError(
        502,
        "AI_INVALID_OUTPUT",
        "AI service returned invalid JSON."
      );
    }

    if (!validateResponse(data)) {
      throw new AppError(
        502,
        "AI_INVALID_OUTPUT",
        "AI service response did not match the expected schema."
      );
    }

    return data;
  }

  async function health(healthTimeoutMs = 2000) {
    if (!normalizedBaseUrl) {
      return { reachable: false, model_configured: false };
    }
    try {
      const response = await fetch(`${normalizedBaseUrl}/internal/health`, {
        method: "GET",
        headers: {
          "X-Internal-Secret": secret || "",
        },
        signal: AbortSignal.timeout(healthTimeoutMs),
      });
      if (!response.ok) {
        return { reachable: false, model_configured: false };
      }
      const data = await response.json();
      return {
        reachable: data?.status === "ok",
        model_configured: Boolean(data?.model_configured),
      };
    } catch {
      return { reachable: false, model_configured: false };
    }
  }

  return {
    health,
    extract(maskedText) {
      return postInternal(
        "/internal/extract",
        { masked_text: maskedText },
        validateInternalExtractResponse
      );
    },
    contradictions({ masked_text, items, masked_reply }) {
      const payload = { masked_text, items };
      if (masked_reply !== undefined) {
        payload.masked_reply = masked_reply;
      }
      return postInternal(
        "/internal/contradictions",
        payload,
        validateInternalContradictionsResponse
      );
    },
    replyExtract({ masked_reply, items, contradictions }) {
      const payload = { masked_reply, items };
      if (Array.isArray(contradictions)) {
        payload.contradictions = contradictions;
      }
      return postInternal(
        "/internal/reply-extract",
        payload,
        validateInternalReplyExtractResponse
      );
    },
  };
}
