'use server';

import { and, eq } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { db, schema } from '@/lib/db';
import { destroySession, requireUser } from '@/lib/auth/session';
import { savePhoto } from '@/lib/files';
import { clean, datingAllowed, dmWith, first, notify, notifyAndEmail, postMessage, sharesGroup } from '@/lib/hr';
import { ASKS } from '@/lib/asks';

const go = (path: string, e?: string) => redirect(e ? `${path}${path.includes('?') ? '&' : '?'}e=${encodeURIComponent(e)}` : path);

export async function saveProfile(fd: FormData) {
  const u = await requireUser();
  const name = clean(fd.get('name'), 80);
  if (name.split(/\s+/).length < 2) go('/profile', 'Add your first and last name.');
  const year = Number(fd.get('year')) || null;
  const d = await db();
  const photoId = await savePhoto(fd.get('photo'), { userId: u.id });
  const dating = fd.get('dating') === 'on';
  await d
    .update(schema.users)
    .set({
      name,
      thenName: clean(fd.get('then'), 80) || null,
      classYear: year,
      job: clean(fd.get('job'), 120) || null,
      work: clean(fd.get('work'), 120) || null,
      city: clean(fd.get('city'), 80) || null,
      about: clean(fd.get('about'), 1500) || null,
      showCity: fd.get('showCity') === 'on',
      openBiz: fd.get('openBiz') === 'on',
      schoolNews: fd.get('schoolNews') === 'on',
      wideSearch: fd.get('wideSearch') === 'on',
      mentor: fd.get('mentor') === 'on',
      dating,
      ...(photoId ? { photoId } : {}),
      ...(fd.get('removePhoto') === 'on' ? { photoId: null } : {}),
    })
    .where(eq(schema.users.id, u.id));
  // Turning dating off erases your crushes.
  if (!dating) await d.delete(schema.crushes).where(eq(schema.crushes.fromId, u.id));
  go('/profile?m=Saved');
}

/** Unfinished business: every ask lands in their Inbox, labeled. */
export async function sendAsk(fd: FormData) {
  const u = await requireUser();
  const to = String(fd.get('to'));
  const kind = String(fd.get('kind'));
  const a = ASKS.find((x) => x.k === kind && !x.dating);
  if (!a) go(`/u/${to}`);
  if (!(await sharesGroup(u.id, to))) go('/home');
  const detail = clean(fd.get('detail'), 200);
  const body = clean(fd.get('body'), 4000);
  const back = `/ask/${to}/${kind}`;
  if (!body || (body === a!.ph && /___/.test(body))) go(back, 'Make it yours: fill in the blanks or write your own.');
  if (a!.detail && !detail) go(back, 'Add the one-line detail.');
  const cid = await dmWith(u.id, to);
  await postMessage(cid, u.id, (detail ? `${a!.detail}: ${detail}\n\n` : '') + body, a!.label);
  await notifyAndEmail(to, `${u.name}: ${a!.label}`, `/c/${cid}`);
  go(`/c/${cid}`);
}

export async function sendMessage(fd: FormData) {
  const u = await requireUser();
  const cid = String(fd.get('conversationId'));
  const body = clean(fd.get('body'), 4000);
  const d = await db();
  const [me] = await d.select().from(schema.convMembers).where(and(eq(schema.convMembers.conversationId, cid), eq(schema.convMembers.userId, u.id)));
  if (!me) go('/inbox');
  if (!body) go(`/c/${cid}`);
  await postMessage(cid, u.id, body);
  const [c] = await d.select().from(schema.conversations).where(eq(schema.conversations.id, cid));
  const others = await d.select().from(schema.convMembers).where(eq(schema.convMembers.conversationId, cid));
  for (const o of others) {
    if (o.userId === u.id) continue;
    if (c.kind === 'dm') await notifyAndEmail(o.userId, `${u.name} sent you a message`, `/c/${cid}`);
    else await notify(o.userId, `${first(u.name)} in ${c.title}`, `/c/${cid}`);
  }
  go(`/c/${cid}`);
}

export async function messageUser(fd: FormData) {
  const u = await requireUser();
  const to = String(fd.get('to'));
  if (!(await sharesGroup(u.id, to))) go('/home');
  const cid = await dmWith(u.id, to);
  go(`/c/${cid}`);
}

export async function leaveChat(fd: FormData) {
  const u = await requireUser();
  const d = await db();
  await d.delete(schema.convMembers).where(and(eq(schema.convMembers.conversationId, String(fd.get('conversationId'))), eq(schema.convMembers.userId, u.id)));
  go('/inbox');
}

/** Secret crush: only between adults who turned dating on; revealed only when mutual. */
export async function crush(fd: FormData) {
  const u = await requireUser();
  const to = String(fd.get('to'));
  const d = await db();
  const [them] = await d.select().from(schema.users).where(eq(schema.users.id, to));
  const back = `/ask/${to}/crush`;
  if (!them || !u.dating || !them.dating || !(await sharesGroup(u.id, to)) || !(await datingAllowed(u.id, to))) go(back);
  if (fd.get('undo') === '1') {
    await d.delete(schema.crushes).where(and(eq(schema.crushes.fromId, u.id), eq(schema.crushes.toId, to)));
    go(back);
  }
  await d.insert(schema.crushes).values({ fromId: u.id, toId: to }).onConflictDoNothing();
  const [back2] = await d.select().from(schema.crushes).where(and(eq(schema.crushes.fromId, to), eq(schema.crushes.toId, u.id)));
  if (back2) {
    const cid = await dmWith(u.id, to);
    await postMessage(cid, u.id, 'It’s mutual. You both had a crush.', 'It’s mutual');
    await notifyAndEmail(to, `It’s mutual with ${first(u.name)}`, `/c/${cid}`);
    await notify(u.id, `It’s mutual with ${first(them!.name)}`, `/c/${cid}`);
  }
  go(back);
}

export async function saveSettings(fd: FormData) {
  const u = await requireUser();
  const d = await db();
  const digest = ['off', 'daily', 'weekly'].includes(String(fd.get('digest'))) ? String(fd.get('digest')) : 'weekly';
  await d.update(schema.users).set({ digest }).where(eq(schema.users.id, u.id));
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith('level:')) continue;
    const gid = k.slice(6);
    const level = ['all', 'replies', 'muted'].includes(String(v)) ? String(v) : 'all';
    await d.update(schema.memberships).set({ level }).where(and(eq(schema.memberships.groupId, gid), eq(schema.memberships.userId, u.id)));
  }
  go('/settings?m=Saved');
}

export async function deleteAccount(fd: FormData) {
  const u = await requireUser();
  if (fd.get('confirm') !== 'DELETE') go('/settings', 'Type DELETE to confirm.');
  const d = await db();
  await destroySession();
  await d.delete(schema.users).where(eq(schema.users.id, u.id));
  redirect('/signin');
}

export async function addFamily(fd: FormData) {
  const u = await requireUser();
  const name = clean(fd.get('name'), 80);
  const rel = ['Sibling', 'Parent', 'Child', 'Spouse', 'Cousin'].includes(String(fd.get('relation'))) ? String(fd.get('relation')) : 'Sibling';
  if (name.split(/\s+/).length < 2) go('/profile', 'Add their full name.');
  const d = await db();
  await d.insert(schema.family).values({ userId: u.id, name, relation: rel, classYear: Number(fd.get('year')) || null });
  go('/profile?m=Family+link+requested');
}
