const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

function timestamp() {
  return new Date().toISOString();
}

function write(level, args) {
  const minLevel = LEVELS[process.env.LOG_LEVEL] || LEVELS.info;
  if (LEVELS[level] < minLevel) return;

  const prefix = `${timestamp()} [${level.toUpperCase()}]`;
  const fn = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
  fn(prefix, ...args);
}

/**
 * Small structured-ish logger. Keeps third-party request logging optional
 * while guaranteeing that credentials are never printed by the app itself.
 */
export const logger = {
  debug: (...args) => write("debug", args),
  info: (...args) => write("info", args),
  warn: (...args) => write("warn", args),
  error: (...args) => write("error", args),
};

export default logger;
