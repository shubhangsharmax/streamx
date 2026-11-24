/**
 * Defensive layer against NoSQL operator injection and prototype pollution.
 * Mongoose already casts values, but rejecting operator keys early produces
 * clean 400 responses and protects raw query usage.
 */
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function sanitizeValue(value, depth = 0) {
  if (depth > 8 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => sanitizeValue(item, depth + 1));

  const sanitized = {};
  for (const [key, item] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    if (key.startsWith("$") || key.includes(".")) continue;
    sanitized[key] = sanitizeValue(item, depth + 1);
  }
  return sanitized;
}

export function mongoSanitize(req, _res, next) {
  if (req.body && typeof req.body === "object") {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === "object") {
    const clean = sanitizeValue(req.query);
    // Express 5 exposes req.query as a getter, assign the sanitized copy
    // to a dedicated property used by validated routes.
    req.sanitizedQuery = clean;
  }
  if (req.params && typeof req.params === "object") {
    const clean = sanitizeValue(req.params);
    Object.keys(req.params).forEach((key) => {
      if (!(key in clean)) delete req.params[key];
    });
    Object.assign(req.params, clean);
  }
  return next();
}

export default mongoSanitize;
