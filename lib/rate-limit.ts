import { env, hasRateLimit } from '@/lib/env';
import { log } from '@/lib/log';

interface CheckOptions {
  limit: number;
  windowSec: number;
}

// In-memory bucket — process-local, resets on cold start. Good enough for
// dev and single-instance prod. For multi-instance, configure Upstash.
const memoryBuckets = new Map<string, { count: number; resetAt: number }>();

export async function checkRateLimit(key: string, opts: CheckOptions): Promise<boolean> {
  if (hasRateLimit()) {
    return checkUpstash(key, opts);
  }
  return checkMemory(key, opts);
}

function checkMemory(key: string, opts: CheckOptions): boolean {
  const now = Date.now();
  const existing = memoryBuckets.get(key);

  if (!existing || existing.resetAt < now) {
    memoryBuckets.set(key, { count: 1, resetAt: now + opts.windowSec * 1000 });
    return true;
  }

  if (existing.count >= opts.limit) {
    return false;
  }

  existing.count++;
  return true;
}

async function checkUpstash(key: string, opts: CheckOptions): Promise<boolean> {
  const url = env.UPSTASH_REDIS_REST_URL!;
  const token = env.UPSTASH_REDIS_REST_TOKEN!;

  // Pipeline: INCR the key, set EXPIRE if it's new. Returns the new count.
  const res = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify([
      ['INCR', `ratelimit:${key}`],
      ['EXPIRE', `ratelimit:${key}`, opts.windowSec, 'NX'],
    ]),
  });

  if (!res.ok) {
    log.warn('ratelimit.upstash_failed_open', { status: res.status });
    return true;
  }

  const data = (await res.json()) as { result: number }[];
  const count = data[0]?.result ?? 0;
  return count <= opts.limit;
}
