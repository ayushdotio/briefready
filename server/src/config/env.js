function parseTrustProxy(raw) {
  if (raw === undefined || raw === null || raw === "") {
    return 1; // Default for single reverse proxy host (e.g. Render)
  }
  if (typeof raw === "boolean" || typeof raw === "number") {
    return raw;
  }
  const trimmed = String(raw).trim().toLowerCase();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  return String(raw).trim();
}

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Validates required startup environment variables.
 * Reports ONLY variable names (never values) so secrets cannot leak to logs.
 */
export function validateRequiredEnv(env = process.env) {
  const errors = [];

  const frontendOrigin = env.FRONTEND_ORIGIN?.trim();
  if (!frontendOrigin) {
    errors.push("FRONTEND_ORIGIN is required");
  } else if (!isValidHttpUrl(frontendOrigin)) {
    errors.push("FRONTEND_ORIGIN must be a valid http(s) origin URL");
  }

  const aiServiceUrl = env.AI_SERVICE_URL?.trim();
  if (!aiServiceUrl) {
    errors.push("AI_SERVICE_URL is required");
  } else if (!isValidHttpUrl(aiServiceUrl)) {
    errors.push("AI_SERVICE_URL must be a valid http(s) URL");
  }

  const internalApiSecret = env.INTERNAL_API_SECRET?.trim();
  const isProduction = env.NODE_ENV?.trim().toLowerCase() === "production";
  if (!internalApiSecret) {
    errors.push("INTERNAL_API_SECRET is required");
  } else if (isProduction && internalApiSecret.length < 32) {
    errors.push("INTERNAL_API_SECRET must be at least 32 characters when NODE_ENV=production");
  }

  if (errors.length > 0) {
    const err = new Error(
      `Missing or invalid required environment variables: ${errors.join("; ")}.`
    );
    err.name = "EnvConfigError";
    throw err;
  }
}

export function getConfig(overrides = {}) {
  const envVersion = process.env.APP_VERSION?.trim();
  const envOrigin = process.env.FRONTEND_ORIGIN?.trim();
  const envMaxChars = Number(process.env.MAX_INPUT_CHARS);
  const envPort = Number(process.env.PORT);
  const envAiUrl = process.env.AI_SERVICE_URL?.trim();
  const envSecret = process.env.INTERNAL_API_SECRET?.trim();
  const envTimeoutMs = Number(process.env.REQUEST_TIMEOUT_MS);
  const envRateWindowMs = Number(process.env.RATE_LIMIT_WINDOW_MS);
  const envRateMax = Number(process.env.RATE_LIMIT_MAX_REQUESTS);

  const modelConfigured =
    overrides.modelConfigured !== undefined
      ? Boolean(overrides.modelConfigured)
      : Boolean(process.env.LLM_API_KEY && process.env.LLM_API_KEY.trim().length > 0);

  return {
    port: overrides.port ?? (Number.isInteger(envPort) && envPort > 0 ? envPort : 3001),
    frontendOrigin:
      overrides.frontendOrigin !== undefined
        ? overrides.frontendOrigin.trim()
        : envOrigin || "",
    maxInputChars:
      overrides.maxInputChars ??
      (Number.isInteger(envMaxChars) && envMaxChars > 0 ? envMaxChars : 5000),
    jsonBodyLimit: overrides.jsonBodyLimit ?? "200kb",
    version: overrides.version ?? (envVersion || "0.1.0"),
    modelConfigured,
    modelConfiguredExplicit:
      overrides.modelConfiguredExplicit !== undefined
        ? Boolean(overrides.modelConfiguredExplicit)
        : overrides.modelConfigured !== undefined,
    aiServiceUrl:
      overrides.aiServiceUrl !== undefined
        ? overrides.aiServiceUrl.trim().replace(/\/+$/, "")
        : (envAiUrl || "http://localhost:8000").replace(/\/+$/, ""),
    internalApiSecret:
      overrides.internalApiSecret !== undefined
        ? overrides.internalApiSecret.trim()
        : envSecret || "",
    aiTimeoutMs:
      overrides.aiTimeoutMs ??
      (Number.isInteger(envTimeoutMs) && envTimeoutMs > 0 ? envTimeoutMs : 15000),
    trustProxy: parseTrustProxy(
      overrides.trustProxy !== undefined
        ? overrides.trustProxy
        : process.env.TRUST_PROXY
    ),
    rateLimitWindowMs:
      overrides.rateLimitWindowMs ??
      (Number.isInteger(envRateWindowMs) && envRateWindowMs > 0
        ? envRateWindowMs
        : 60000),
    rateLimitMax:
      overrides.rateLimitMax ??
      (Number.isInteger(envRateMax) && envRateMax > 0 ? envRateMax : 30),
  };
}
