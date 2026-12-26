type Bucket = {
  count: number;
  resetAt: number;
};

type RateLimitState = {
  buckets: Map<string, Bucket>;
};

const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 8;

const globalForRateLimit = globalThis as unknown as {
  __sbRateLimit?: RateLimitState;
};

function getState(): RateLimitState {
  if (!globalForRateLimit.__sbRateLimit) {
    globalForRateLimit.__sbRateLimit = { buckets: new Map() };
  }

  return globalForRateLimit.__sbRateLimit;
}

export type RateLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number };

/**
 * Best-effort in-memory rate limiting. It protects a single instance from
 * bursts; production-grade limits should be enforced at the edge or in a
 * shared store.
 */
export function consumeRateLimit(key: string): RateLimitResult {
  const state = getState();
  const now = Date.now();

  if (state.buckets.size > 5_000) {
    for (const [bucketKey, bucket] of state.buckets) {
      if (bucket.resetAt <= now) state.buckets.delete(bucketKey);
    }
  }

  const existing = state.buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    state.buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true };
  }

  if (existing.count >= MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true };
}

export function getClientKey(source: Request | Headers): string {
  const headers = source instanceof Headers ? source : source.headers;
  const forwarded = headers.get("x-forwarded-for");

  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  return headers.get("x-real-ip") ?? "unknown";
}
