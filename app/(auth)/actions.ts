'use server';

import { and, eq, isNull, or, sql } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { db, schema } from '@/lib/db';
import { issueCode, verifyCode } from '@/lib/auth/codes';
import { createSession, destroySession, getUser } from '@/lib/auth/session';
import { looksLikeEmail, normEmail } from '@/lib/auth/crypto';
import { clean, getGroup, notify, admins, first } from '@/lib/hr';

async function findOrCreateUser(email: string) {
  const d = await db();
  const [u] = await d.select().from(schema.users).where(eq(schema.users.email, email));
  if (u) return u;
  const [c] = await d.insert(schema.users).values({ email }).returning();
  return c;
}

export async function startCode(emailIn: string, purpose: 'signin' | 'invite', token?: string) {
  const email = normEmail(String(emailIn ?? ''));
  if (!looksLikeEmail(email)) return { ok: false, error: 'Enter a valid email address.' };
  return issueCode(email, purpose, { token: token ?? null });
}

/** Join a group from an invitation or a group link, following the group's join rule. */
async function acceptInto(userId: string, token: string) {
  const d = await db();
  const [inv] = await d.select().from(schema.invites).where(eq(schema.invites.token, token));
  const groupId = inv?.groupId ?? (await d.select().from(schema.groups).where(eq(schema.groups.inviteToken, token)))[0]?.id;
  if (!groupId) return null;
  const g = await getGroup(groupId);
  if (!g) return null;
  const [have] = await d.select().from(schema.memberships).where(and(eq(schema.memberships.groupId, g.id), eq(schema.memberships.userId, userId)));
  if (have) return g.id;
  // A personal invitation counts as a vouch from the member who sent it.
  const vouched = Boolean(inv);
  const active = g.joinRule === 'link' || (g.joinRule === 'match' && vouched);
  await d.insert(schema.memberships).values({
    groupId: g.id,
    userId,
    status: active ? 'active' : 'requested',
    verified: vouched ? 'invited' : null,
    vouchedBy: inv?.invitedBy ?? null,
  });
  if (inv && !inv.acceptedAt) {
    await d.update(schema.invites).set({ acceptedAt: new Date() }).where(eq(schema.invites.id, inv.id));
    await notify(inv.invitedBy, `${inv.name} accepted your invitation to ${g.name}`, `/g/${g.id}`);
  }
  if (!active) for (const a of await admins(g.id)) await notify(a.id, `Someone asked to join ${g.name}`, `/g/${g.id}/admin`);
  return g.id;
}

export async function finishCode(emailIn: string, code: string, purpose: 'signin' | 'invite') {
  const email = normEmail(String(emailIn ?? ''));
  const v = await verifyCode<{ token: string | null }>(email, code, purpose);
  if (!v.ok) return { ok: false, error: v.error };
  const user = await findOrCreateUser(email);
  await createSession(user.id);
  let next = '/home';
  if (v.payload?.token) {
    const gid = await acceptInto(user.id, v.payload.token);
    if (gid) next = `/g/${gid}`;
  }
  if (!user.profileDoneAt || !user.adultAt) next = `/welcome?next=${encodeURIComponent(next)}`;
  return { ok: true, next };
}

export async function saveWelcome(fd: FormData) {
  const u = await getUser();
  if (!u) redirect('/signin');
  const name = clean(fd.get('name'), 80);
  const year = Number(fd.get('year')) || null;
  const next = String(fd.get('next') || '/home');
  const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/home';
  const back = (e: string) => redirect(`/welcome?next=${encodeURIComponent(safeNext)}&e=${encodeURIComponent(e)}`);
  if (name.split(/\s+/).length < 2) back('Add your first and last name so classmates can find you.');
  if (year && (year < 1930 || year > new Date().getFullYear() + 1)) back('Check your class year.');
  if (fd.get('adult') !== 'on') back('Homeroom is for adults 18 and older. Please confirm to continue.');
  const d = await db();
  await d
    .update(schema.users)
    .set({
      name,
      thenName: clean(fd.get('then'), 80) || null,
      classYear: year,
      job: clean(fd.get('job'), 120) || null,
      city: clean(fd.get('city'), 80) || null,
      adultAt: new Date(),
      profileDoneAt: new Date(),
    })
    .where(eq(schema.users.id, u.id));
  // Link this person to roster names from yearbooks that match.
  const then = clean(fd.get('then'), 80).toLowerCase();
  await d
    .update(schema.rosterNames)
    .set({ userId: u.id })
    .where(
      and(
        isNull(schema.rosterNames.userId),
        or(sql`lower(${schema.rosterNames.name}) = ${name.toLowerCase()}`, then ? sql`lower(${schema.rosterNames.name}) = ${then}` : sql`false`)
      )
    );
  redirect(safeNext);
}

export async function signOut() {
  await destroySession();
  redirect('/signin');
}

export async function whoInvited(token: string) {
  const d = await db();
  const [inv] = await d.select().from(schema.invites).where(eq(schema.invites.token, token));
  const gid = inv?.groupId ?? (await d.select().from(schema.groups).where(eq(schema.groups.inviteToken, token)))[0]?.id;
  if (!gid) return null;
  const g = await getGroup(gid);
  if (!g) return null;
  let by: string | null = null;
  let note: string | null = null;
  if (inv) {
    const [u] = await d.select().from(schema.users).where(eq(schema.users.id, inv.invitedBy));
    by = u?.name || null;
    note = inv.note;
  }
  return { group: g, by: by ? first(by) : null, byFull: by, note };
}
