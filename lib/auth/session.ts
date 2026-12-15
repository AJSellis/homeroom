import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { and, eq, gt } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { isProd } from '@/lib/env';
import { newToken, sha256 } from './crypto';

export const SESSION_COOKIE = 'hr_session';
const DAYS = 60;

export async function createSession(userId: string) {
  const token = newToken();
  const d = await db();
  await d.insert(schema.sessions).values({ tokenHash: sha256(token), userId, expiresAt: new Date(Date.now() + DAYS * 86_400_000) });
  await d.update(schema.users).set({ lastSignInAt: new Date() }).where(eq(schema.users.id, userId));
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isProd() && !process.env.HR_INSECURE_COOKIE,
    sameSite: 'lax',
    path: '/',
    maxAge: DAYS * 86_400,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const d = await db();
    await d.delete(schema.sessions).where(eq(schema.sessions.tokenHash, sha256(token)));
  }
  jar.delete(SESSION_COOKIE);
}

export type User = typeof schema.users.$inferSelect;

export const getUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const d = await db();
  const [s] = await d
    .select()
    .from(schema.sessions)
    .where(and(eq(schema.sessions.tokenHash, sha256(token)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  if (!s) return null;
  const [u] = await d.select().from(schema.users).where(eq(schema.users.id, s.userId)).limit(1);
  return u ?? null;
});

/** Signed in, adult confirmed, profile done. */
export async function requireUser(): Promise<User> {
  const u = await getUser();
  if (!u) redirect('/signin');
  if (!u.profileDoneAt || !u.adultAt) redirect('/welcome');
  return u;
}
