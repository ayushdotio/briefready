export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

export function createErrorBody(code, message) {
  return {
    error: {
      code,
      message,
    },
  };
}

// Single Express error handler producing ErrorResponse for all errors.
// Never logs request text, reply text, or personal data.
export function errorHandler(err, _req, res, _next) {
  if (res.headersSent) {
    return;
  }

  if (err instanceof AppError) {
    return res.status(err.status).json(createErrorBody(err.code, err.message));
  }

  // Malformed JSON from express.json() / body-parser
  if (
    err?.type === "entity.parse.failed" ||
    (err instanceof SyntaxError && err.status === 400 && "body" in err)
  ) {
    return res
      .status(400)
      .json(createErrorBody("INVALID_REQUEST", "Malformed JSON request body."));
  }

  // Oversized body from express.json() / body-parser (> 200kb)
  if (err?.type === "entity.too.large" || err?.status === 413) {
    return res
      .status(413)
      .json(
        createErrorBody(
          "INPUT_TOO_LONG",
          "Request body exceeds the 200kb size limit."
        )
      );
  }

  return res
    .status(500)
    .json(createErrorBody("INTERNAL_ERROR", "An unexpected server error occurred."));
}
