import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '@/lib/env';

// A server-only secret: OPTOUT_SECRET if set, otherwise derived from the database URL.
const key = () => process.env.OPTOUT_SECRET || env.DATABASE_URL || 'homeroom-dev-optout';

export function optOutSig(contact: string) {
  return createHmac('sha256', key()).update(contact.toLowerCase()).digest('base64url').slice(0, 22);
}

export function verifyOptOut(contact: string, sig: string) {
  const a = Buffer.from(optOutSig(contact));
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function optOutUrl(base: string, contact: string) {
  return `${base}/u/out?c=${encodeURIComponent(contact.toLowerCase())}&s=${optOutSig(contact)}`;
}
