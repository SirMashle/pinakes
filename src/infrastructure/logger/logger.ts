type LogLevel = "info" | "warn" | "error";

interface LogEntry {
  level: LogLevel;
  msg: string;
  scope: string;
  ts: string;
  meta?: Record<string, unknown>;
}

function emit(level: LogLevel, scope: string, msg: string, meta?: Record<string, unknown>): void {
  const entry: LogEntry = {
    level,
    scope,
    msg,
    ts: new Date().toISOString(),
    ...(meta ? { meta } : {}),
  };

  if (process.env.NODE_ENV === "test") {
    return;
  }

  const serialized = JSON.stringify(entry);
  if (level === "error") {
    console.error(serialized);
  } else if (level === "warn") {
    console.warn(serialized);
  } else {
    console.info(serialized);
  }
}

export const logger = {
  info: (scope: string, msg: string, meta?: Record<string, unknown>) => emit("info", scope, msg, meta),
  warn: (scope: string, msg: string, meta?: Record<string, unknown>) => emit("warn", scope, msg, meta),
  error: (scope: string, msg: string, meta?: Record<string, unknown>) => emit("error", scope, msg, meta),
};
