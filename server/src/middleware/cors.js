export function createCorsMiddleware(frontendOrigin) {
  const allowedOrigin = typeof frontendOrigin === "string" ? frontendOrigin.trim() : "";

  return function corsMiddleware(req, res, next) {
    const requestOrigin = req.headers.origin;
    res.setHeader("Vary", "Origin");

    const isAllowed =
      Boolean(allowedOrigin) &&
      typeof requestOrigin === "string" &&
      requestOrigin === allowedOrigin;

    if (isAllowed) {
      res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    }

    if (req.method === "OPTIONS") {
      return res.status(isAllowed ? 204 : 403).end();
    }

    next();
  };
}
