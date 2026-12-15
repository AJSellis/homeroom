import 'server-only';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { codeEmail, sendEmail } from '@/lib/email';
import { showDevCodes } from '@/lib/env';
import { checkRateLimit } from '@/lib/rate-limit';
import { normEmail, sameHash, sha256, sixDigits } from './crypto';

const TTL_MIN = 10;
const MAX_ATTEMPTS = 5;

export type CodePurpose = 'signin' | 'invite';

export interface IssueResult {
  ok: boolean;
  error?: string;
  /** only in development without an email provider */
  devCode?: string;
}

const hashFor = (email: string, code: string) => sha256(`${normEmail(email)}:${code}`);

export async function issueCode(email: string, purpose: CodePurpose, payload: unknown): Promise<IssueResult> {
  const e = normEmail(email);
  if (!(await checkRateLimit(`code:${e}`, { limit: 5, windowSec: 15 * 60 }))) {
    return { ok: false, error: 'Too many codes. Wait a few minutes and try again.' };
  }
  const code = sixDigits();
  const d = await db();
  // One live code per email: retire older ones.
  await d
    .update(schema.authCodes)
    .set({ usedAt: new Date() })
    .where(and(eq(schema.authCodes.email, e), isNull(schema.authCodes.usedAt)));
  await d.insert(schema.authCodes).values({
    email: e,
    codeHash: hashFor(e, code),
    purpose,
    payload: payload as object,
    expiresAt: new Date(Date.now() + TTL_MIN * 60_000),
  });
  const m = codeEmail(code);
  const sent = await sendEmail(e, m.subject, m.text);
  if (!sent) return { ok: false, error: 'We couldn’t send the email. Try again in a minute.' };
  return { ok: true, devCode: showDevCodes() ? code : undefined };
}

export interface VerifyResult<T> {
  ok: boolean;
  error?: string;
  payload?: T;
}

export async function verifyCode<T>(email: string, code: string, purpose: CodePurpose): Promise<VerifyResult<T>> {
  const e = normEmail(email);
  const c = code.replace(/\D/g, '');
  if (c.length !== 6) return { ok: false, error: 'Enter the six digits.' };
  const d = await db();
  const [row] = await d
    .select()
    .from(schema.authCodes)
    .where(
      and(
        eq(schema.authCodes.email, e),
        eq(schema.authCodes.purpose, purpose),
        isNull(schema.authCodes.usedAt),
        gt(schema.authCodes.expiresAt, new Date())
      )
    )
    .orderBy(desc(schema.authCodes.createdAt))
    .limit(1);
  if (!row) return { ok: false, error: 'That code has expired. Send a new one.' };
  if (row.attempts >= MAX_ATTEMPTS) return { ok: false, error: 'Too many tries. Send a new code.' };
  if (!sameHash(row.codeHash, hashFor(e, c))) {
    await d
      .update(schema.authCodes)
      .set({ attempts: row.attempts + 1 })
      .where(eq(schema.authCodes.id, row.id));
    return { ok: false, error: 'That code isn’t right. Check the email and try again.' };
  }
  await d.update(schema.authCodes).set({ usedAt: new Date() }).where(eq(schema.authCodes.id, row.id));
  return { ok: true, payload: row.payload as T };
}
