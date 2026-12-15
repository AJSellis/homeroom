'use server';

import { and, eq, isNull } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db, schema } from '@/lib/db';
import { requireUser } from '@/lib/auth/session';
import { access, belongsToPlace, clean, facultyAt, fmtWhen, getGroup, getPlace, isPlaceAdmin, newGroupToken, notify, notifyAndEmail } from '@/lib/hr';

const go = (path: string, e?: string) => redirect(e ? `${path}${path.includes('?') ? '&' : '?'}e=${encodeURIComponent(e)}` : path);
const isId = (s: unknown) => /^[0-9a-f-]{36}$/.test(String(s));

/* ---------- faculty ---------- */
export async function claimFaculty(fd: FormData) {
  const u = await requireUser();
  const place = await getPlace(String(fd.get('placeId')));
  if (!place) go('/groups');
  const back = `/faculty/${place!.id}`;
  const title = clean(fd.get('title'), 80);
  if (!title) go(back, 'Say what you taught or did, e.g. "History teacher".');
  const d = await db();
  const admin = await isPlaceAdmin(u.id, place!.id);
  await d
    .insert(schema.faculty)
    .values({ placeId: place!.id, userId: u.id, title, years: clean(fd.get('years'), 40) || null, verifiedAt: admin ? new Date() : null, verifiedBy: admin ? u.id : null })
    .onConflictDoUpdate({ target: [schema.faculty.placeId, schema.faculty.userId], set: { title, years: clean(fd.get('years'), 40) || null } });
  // School staff confirm; so can any alum who remembers you.
  const d2 = await d.select({ userId: schema.placeAdmins.userId }).from(schema.placeAdmins).where(eq(schema.placeAdmins.placeId, place!.id));
  for (const a of d2) if (a.userId !== u.id) await notify(a.userId, `${u.name} says they were ${title} at ${place!.name}. Confirm?`, back);
  go(`${back}?m=${encodeURIComponent(admin ? 'You’re listed as faculty.' : 'You’re listed. Once the school or an alum confirms you, you can run courses.')}`);
}

export async function confirmFaculty(fd: FormData) {
  const u = await requireUser();
  const d = await db();
  const id = String(fd.get('id'));
  if (!isId(id)) go('/groups');
  const [f] = await d.select().from(schema.faculty).where(eq(schema.faculty.id, id));
  if (!f) go('/groups');
  const back = `/faculty/${f.placeId}`;
  if (f.userId === u.id) go(back, 'Someone else has to confirm you.');
  const ok = (await isPlaceAdmin(u.id, f.placeId)) || (await belongsToPlace(u.id, f.placeId));
  if (!ok) go(back, 'Only alumni and staff of this school can confirm faculty.');
  if (!f.verifiedAt) {
    await d.update(schema.faculty).set({ verifiedAt: new Date(), verifiedBy: u.id }).where(eq(schema.faculty.id, id));
    await notifyAndEmail(f.userId, `${u.name} confirmed you as faculty. You can start a course now.`, back);
  }
  go(`${back}?m=Confirmed`);
}

/* ---------- courses ---------- */
export async function createCourse(fd: FormData) {
  const u = await requireUser();
  const place = await getPlace(String(fd.get('placeId')));
  if (!place) go('/groups');
  const back = `/course/new?place=${place!.id}`;
  const f = await facultyAt(u.id, place!.id);
  if (!f?.verifiedAt) go(`/faculty/${place!.id}`, 'Courses are for confirmed faculty.');
  const name = clean(fd.get('name'), 90);
  if (!name) go(back, 'Give the course a name.');
  const about = clean(fd.get('about'), 2000);
  const joinRule = fd.get('open') === 'admin' ? 'admin' : 'link';
  const d = await db();
  const [g] = await d
    .insert(schema.groups)
    .values({ placeId: place!.id, kind: 'course', name, about: about || null, joinRule, inviteToken: newGroupToken(), createdBy: u.id, hourWhen: clean(fd.get('when'), 80) || null })
    .returning();
  await d.insert(schema.memberships).values({ groupId: g.id, userId: u.id, role: 'admin', status: 'active', verified: 'faculty' });
  for (const t of ['Introductions', 'Questions', 'Reading and resources']) await d.insert(schema.topics).values({ groupId: g.id, title: t, createdBy: u.id, pinned: t === 'Introductions' });
  go(`/g/${g.id}?t=forum&m=${encodeURIComponent('Course created. Share the invite link or post it in your class groups.')}`);
}

/* ---------- forums ---------- */
async function memberOf(groupId: string) {
  const u = await requireUser();
  const g = await getGroup(groupId);
  if (!g) go('/groups');
  const a = await access(u, g!);
  if (!a.member) go(`/g/${groupId}`);
  return { u, g: g!, a };
}

export async function createTopic(fd: FormData) {
  const { u, g } = await memberOf(String(fd.get('groupId')));
  const title = clean(fd.get('title'), 90);
  if (!title) go(`/g/${g.id}?t=forum`, 'Name the topic.');
  const d = await db();
  const [dup] = await d.select().from(schema.topics).where(and(eq(schema.topics.groupId, g.id), eq(schema.topics.title, title)));
  if (dup) go(`/g/${g.id}/forum/${dup.id}`);
  const [t] = await d.insert(schema.topics).values({ groupId: g.id, title, about: clean(fd.get('about'), 400) || null, createdBy: u.id }).returning();
  go(`/g/${g.id}/forum/${t.id}`);
}

export async function createThread(fd: FormData) {
  const { u, g } = await memberOf(String(fd.get('groupId')));
  const topicId = String(fd.get('topicId'));
  const d = await db();
  const [t] = isId(topicId) ? await d.select().from(schema.topics).where(and(eq(schema.topics.id, topicId), eq(schema.topics.groupId, g.id))) : [];
  if (!t) go(`/g/${g.id}?t=forum`);
  const title = clean(fd.get('title'), 140);
  const body = clean(fd.get('body'), 5000);
  if (!title || !body) go(`/g/${g.id}/forum/${t.id}`, 'Add a title and a few words.');
  const [p] = await d.insert(schema.posts).values({ groupId: g.id, userId: u.id, kind: 'post', title, body, topicId: t.id }).returning();
  go(`/p/${p.id}`);
}

export async function pinTopic(fd: FormData) {
  const { g, a } = await memberOf(String(fd.get('groupId')));
  if (!a.admin) go(`/g/${g.id}?t=forum`);
  const d = await db();
  const id = String(fd.get('topicId'));
  if (isId(id)) await d.update(schema.topics).set({ pinned: fd.get('pinned') === '1' }).where(and(eq(schema.topics.id, id), eq(schema.topics.groupId, g.id)));
  go(`/g/${g.id}?t=forum`);
}

/* ---------- video rooms ---------- */
export async function createRoom(fd: FormData) {
  const { u, g } = await memberOf(String(fd.get('groupId')));
  const title = clean(fd.get('title'), 90) || `${g.name} live`;
  const when = String(fd.get('when') || '');
  const startsAt = when ? new Date(`${when}:00-05:00`) : null;
  if (startsAt && Number.isNaN(startsAt.getTime())) go(`/g/${g.id}?t=live`, 'Pick a valid time.');
  const d = await db();
  const [r] = await d.insert(schema.rooms).values({ groupId: g.id, title, startsAt, createdBy: u.id }).returning();
  const members = await d.select({ userId: schema.memberships.userId }).from(schema.memberships).where(and(eq(schema.memberships.groupId, g.id), eq(schema.memberships.status, 'active')));
  const text = startsAt ? `${u.name} scheduled “${title}” in ${g.name} for ${fmtWhen(startsAt)}` : `${u.name} is live now in ${g.name}: ${title}`;
  for (const m of members) if (m.userId !== u.id) await notify(m.userId, text, `/room/${r.id}`);
  await d.insert(schema.posts).values({ groupId: g.id, userId: u.id, kind: 'post', title: startsAt ? `Live: ${title}` : `Live now: ${title}`, body: startsAt ? `Video room opens ${fmtWhen(startsAt)}. Join from the Live tab.` : 'Video room is open. Join from the Live tab.' });
  revalidatePath(`/g/${g.id}`);
  go(startsAt ? `/g/${g.id}?t=live` : `/room/${r.id}`);
}

export async function endRoom(fd: FormData) {
  const u = await requireUser();
  const d = await db();
  const id = String(fd.get('roomId'));
  if (!isId(id)) go('/home');
  const [r] = await d.select().from(schema.rooms).where(eq(schema.rooms.id, id));
  if (!r) go('/home');
  let ok = r.createdBy === u.id;
  if (!ok && r.groupId) ok = (await access(u, (await getGroup(r.groupId))!)).admin;
  if (ok) {
    await d.update(schema.rooms).set({ endedAt: new Date() }).where(eq(schema.rooms.id, id));
    await d.delete(schema.roomPeers).where(eq(schema.roomPeers.roomId, id));
  }
  go(r.groupId ? `/g/${r.groupId}?t=live` : r.conversationId ? `/c/${r.conversationId}` : '/home');
}

/** Video call from any chat, 1:1 or group: reuses the open room if there is one. */
export async function startCall(fd: FormData) {
  const u = await requireUser();
  const cid = String(fd.get('conversationId'));
  if (!isId(cid)) go('/inbox');
  const d = await db();
  const [me] = await d.select().from(schema.convMembers).where(and(eq(schema.convMembers.conversationId, cid), eq(schema.convMembers.userId, u.id)));
  if (!me) go('/inbox');
  const [open] = await d.select().from(schema.rooms).where(and(eq(schema.rooms.conversationId, cid), isNull(schema.rooms.endedAt)));
  if (open) go(`/room/${open.id}`);
  const [r] = await d.insert(schema.rooms).values({ conversationId: cid, title: 'Video call', createdBy: u.id }).returning();
  const people = await d.select({ userId: schema.convMembers.userId }).from(schema.convMembers).where(eq(schema.convMembers.conversationId, cid));
  for (const p of people) if (p.userId !== u.id) await notifyAndEmail(p.userId, `${u.name} started a video call`, `/room/${r.id}`);
  go(`/room/${r.id}`);
}
