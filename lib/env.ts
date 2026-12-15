/**
 * Environment variables, read in one place.
 *
 * Local development needs none of these: the database falls back to an
 * embedded Postgres (PGlite) in ./.data and sign-in codes are shown on screen
 * instead of emailed. Production needs DATABASE_URL, RESEND_API_KEY,
 * EMAIL_FROM and APP_URL.
 */

type EnvSpec = {
  DATABASE_URL: string | undefined;
  RESEND_API_KEY: string | undefined;
  EMAIL_FROM: string | undefined;
  APP_URL: string | undefined;
  ANTHROPIC_API_KEY: string | undefined;
  CRON_SECRET: string | undefined;
  UPSTASH_REDIS_REST_URL: string | undefined;
  UPSTASH_REDIS_REST_TOKEN: string | undefined;
  PGLITE_DIR: string | undefined;
  NODE_ENV: 'development' | 'production' | 'test';
};

function readEnv(): EnvSpec {
  const e = process.env;
  return {
    DATABASE_URL: e.DATABASE_URL || e.POSTGRES_URL || undefined,
    RESEND_API_KEY: e.RESEND_API_KEY || undefined,
    EMAIL_FROM: e.EMAIL_FROM || undefined,
    APP_URL: e.APP_URL || undefined,
    ANTHROPIC_API_KEY: e.ANTHROPIC_API_KEY || undefined,
    CRON_SECRET: e.CRON_SECRET || undefined,
    UPSTASH_REDIS_REST_URL: e.UPSTASH_REDIS_REST_URL || undefined,
    UPSTASH_REDIS_REST_TOKEN: e.UPSTASH_REDIS_REST_TOKEN || undefined,
    PGLITE_DIR: e.PGLITE_DIR || undefined,
    NODE_ENV: (e.NODE_ENV as EnvSpec['NODE_ENV']) || 'development',
  };
}

const REQUIRED_IN_PROD: (keyof EnvSpec)[] = ['DATABASE_URL', 'RESEND_API_KEY', 'EMAIL_FROM', 'APP_URL'];

function validate(spec: EnvSpec): EnvSpec {
  if (spec.NODE_ENV === 'production' && !process.env.HOMEROOM_DEMO) {
    const missing = REQUIRED_IN_PROD.filter((k) => !spec[k]);
    if (missing.length > 0 && process.env.NEXT_PHASE !== 'phase-production-build') {
      console.warn('[env] Missing in production:', missing.join(', '));
    }
  }
  return spec;
}

export const env = validate(readEnv());

export function isProd(): boolean {
  return env.NODE_ENV === 'production';
}

/** True when sign-in codes are emailed. When false, codes show on screen (dev only). */
export function hasEmail(): boolean {
  return Boolean(env.RESEND_API_KEY && env.EMAIL_FROM);
}

/** Codes may be shown on screen only when email isn't set up and we're not in real production. */
export function showDevCodes(): boolean {
  return !hasEmail() && (!isProd() || Boolean(process.env.HOMEROOM_DEMO));
}

export function appUrl(): string {
  return (env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
}

export function hasAnthropicKey(): boolean {
  return Boolean(env.ANTHROPIC_API_KEY);
}

export function hasRateLimit(): boolean {
  return Boolean(env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN);
}
