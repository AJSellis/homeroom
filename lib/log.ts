/**
 * Structured logger.
 *
 * In dev: human-readable, color-coded.
 * In prod: JSON one-line-per-event, parseable by Axiom, Datadog, Sentry, etc.
 *
 * Usage:
 *   import { log } from '@/lib/log';
 *   log.info('chat.message_received', { userId, threadId });
 *   log.error('gmail.sync_failed', { orgId, error });
 *
 * Why centralize: when you wire Sentry or Axiom later, you change one file.
 * Every `console.error` in this codebase should route through here.
 */

import { isProd } from './env';

type Level = 'debug' | 'info' | 'warn' | 'error';

interface LogContext {
  [key: string]: unknown;
}

function serialize(level: Level, event: string, context: LogContext): string {
  if (isProd()) {
    return JSON.stringify({
      ts: new Date().toISOString(),
      level,
      event,
      ...context,
    });
  }
  const parts = [`[${level}] ${event}`];
  if (Object.keys(context).length > 0) {
    parts.push(JSON.stringify(context));
  }
  return parts.join(' ');
}

function emit(level: Level, event: string, context: LogContext): void {
  const normalized = normalizeContext(context);
  const line = serialize(level, event, normalized);
  switch (level) {
    case 'error':
      console.error(line);
      void sendToSentry('error', event, normalized);
      break;
    case 'warn':
      console.warn(line);
      void sendToSentry('warning', event, normalized);
      break;
    case 'info':
      console.log(line);
      break;
    case 'debug':
      if (!isProd()) console.log(line);
      break;
  }
}

async function sendToSentry(_s: 'error' | 'warning', _e: string, _c: LogContext): Promise<void> {
  // Error tracking can be added later; structured logs go to Vercel's log view.
}

function normalizeContext(ctx: LogContext): LogContext {
  const out: LogContext = {};
  for (const [key, value] of Object.entries(ctx)) {
    if (value instanceof Error) {
      out[key] = { message: value.message, stack: value.stack, name: value.name };
    } else {
      out[key] = value;
    }
  }
  return out;
}

export const log = {
  debug: (event: string, context: LogContext = {}) => emit('debug', event, context),
  info: (event: string, context: LogContext = {}) => emit('info', event, context),
  warn: (event: string, context: LogContext = {}) => emit('warn', event, context),
  error: (event: string, context: LogContext = {}) => emit('error', event, context),
};

/**
 * Use to wrap a block where any thrown error should be logged but not
 * propagated. Returns null on failure. Use sparingly; let real errors bubble.
 */
export async function logOnError<T>(event: string, ctx: LogContext, fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (err) {
    log.error(event, { ...ctx, error: err });
    return null;
  }
}
