export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

interface BreakerRecord {
  state: CircuitState;
  failures: number;
  lastFailureAt: number | null;
  lastSuccessAt: number | null;
}

const breakers = new Map<string, BreakerRecord>();

const FAILURE_THRESHOLD = 2;
const COOLDOWN_MS = 60_000;

function getRecord(name: string): BreakerRecord {
  let rec = breakers.get(name);
  if (!rec) {
    rec = {
      state: "CLOSED",
      failures: 0,
      lastFailureAt: null,
      lastSuccessAt: null,
    };
    breakers.set(name, rec);
  }
  return rec;
}

export class CircuitOpenError extends Error {
  constructor(provider: string) {
    super(`Источник ${provider} временно изолирован предохранителем`);
    this.name = "CircuitOpenError";
  }
}

export async function executeWithResilience<T>(
  providerName: string,
  fn: (signal: AbortSignal) => Promise<T>,
  opts: { timeoutMs?: number; retries?: number } = {}
): Promise<T> {
  const timeoutMs = opts.timeoutMs ?? 5500;
  const retries = opts.retries ?? 1;
  const rec = getRecord(providerName);
  const now = Date.now();

  if (rec.state === "OPEN") {
    if (rec.lastFailureAt && now - rec.lastFailureAt >= COOLDOWN_MS) {
      rec.state = "HALF_OPEN";
    } else {
      throw new CircuitOpenError(providerName);
    }
  }

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const result = await fn(controller.signal);
      clearTimeout(timer);
      rec.state = "CLOSED";
      rec.failures = 0;
      rec.lastSuccessAt = Date.now();
      return result;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("429")) {
        // Immediate circuit open on upstream rate-limit to keep searches fast
        rec.failures = FAILURE_THRESHOLD;
        rec.lastFailureAt = Date.now();
        rec.state = "OPEN";
        throw err;
      }
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 220 * (attempt + 1)));
      }
    }
  }

  rec.failures += 1;
  rec.lastFailureAt = Date.now();
  if (rec.failures >= FAILURE_THRESHOLD) {
    rec.state = "OPEN";
  }

  throw lastError;
}

export function getProvidersHealthSnapshot(): Record<string, BreakerRecord> {
  const out: Record<string, BreakerRecord> = {};
  for (const name of [
    "fantlab",
    "ast",
    "rsl",
    "open_library",
    "google_books",
    "apple_books",
    "internet_archive",
    "crossref",
    "gutendex",
  ]) {
    out[name] = { ...getRecord(name) };
  }
  return out;
}
