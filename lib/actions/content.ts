'use server';

import { and, eq, isNull, sql } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db, schema } from '@/lib/db';
import { requireUser } from '@/lib/auth/session';
import { files, savePhoto } from '@/lib/files';
import { access, admins, clean, first, getGroup, groupChat, notify, LIFE_TYPES } from '@/lib/hr';
import { BOARD_TYPES } from '@/lib/db/schema';

const go = (path: string, e?: string) => redirect(e ? `${path}${path.includes('?') ? '&' : '?'}e=${encodeURIComponent(e)}` : path);

async function memberOf(groupId: string) {
  const u = await requireUser();
  const g = await getGroup(groupId);
  if (!g) go('/groups');
  const a = await access(u, g!);
  if (!a.member) go(`/g/${groupId}`);
  return { u, g: g!, a };
}

/* ---------- posts ---------- */
export async function createPost(fd: FormData) {
  const { u, g } = await memberOf(String(fd.get('groupId')));
  const d = await db();
  const kind = String(fd.get('kind') || 'post');
  const body = clean(fd.get('body'), 5000);
  const back = `/g/${g.id}/new?kind=${kind}`;
  if (kind === 'poll') {
    const title = clean(fd.get('title'), 140);
    const opts = fd.getAll('opt').map((o) => clean(o, 80)).filter(Boolean).slice(0, 6);
    if (!title) go(back, 'Ask a question.');
    if (opts.length < 2) go(back, 'Add at least two choices.');
    await d.insert(schema.posts).values({ groupId: g.id, userId: u.id, kind: 'poll', title, body: title, poll: opts });
    go(`/g/${g.id}`);
  }
  if (kind === 'life') {
    const life = LIFE_TYPES.includes(String(fd.get('life'))) ? String(fd.get('life')) : 'New job';
    const who = clean(fd.get('who'), 80);
    if (life === 'In memory' && who.split(/\s+/).length < 2) go(back, 'Add their full name.');
    if (!body) go(back, 'Add a few words.');
    const [p] = await d
      .insert(schema.posts)
      .values({ groupId: g.id, userId: u.id, kind: 'life', life, who: who || null, title: life === 'In memory' ? `In memory of ${who}` : life, body })
      .returning();
    go(life === 'In memory' ? `/p/${p.id}` : `/g/${g.id}`);
  }
  const photoId = await savePhoto(fd.get('photo'), { userId: u.id, groupId: g.id });
  if (!body && !photoId) go(fd.get('quick') ? `/g/${g.id}` : back, 'Write something or add a photo.');
  await d.insert(schema.posts).values({ groupId: g.id, userId: u.id, kind: 'post', title: clean(fd.get('title'), 140) || null, body, photoId });
  revalidatePath(`/g/${g.id}`);
  go(`/g/${g.id}`);
}

async function postAndMember(postId: string) {
  const u = await requireUser();
  const d = await db();
  const [p] = await d.select().from(schema.posts).where(eq(schema.posts.id, postId));
  if (!p) go('/home');
  const g = await getGroup(p.groupId);
  const a = await access(u, g!);
  if (!a.member) go(`/g/${p.groupId}`);
  return { u, p, g: g!, d };
}

export async function reply(fd: FormData) {
  const { u, p, g, d } = await postAndMember(String(fd.get('postId')));
  const body = clean(fd.get('body'), 3000);
  if (!body) go(`/p/${p.id}`);
  await d.insert(schema.replies).values({ postId: p.id, userId: u.id, body });
  if (p.userId && p.userId !== u.id) await notify(p.userId, `${first(u.name)} replied to your post in ${g.name}`, `/p/${p.id}`);
  go(`/p/${p.id}`);
}

export async function vote(fd: FormData) {
  const { u, p, d } = await postAndMember(String(fd.get('postId')));
  const option = Number(fd.get('option'));
  const [have] = await d.select().from(schema.votes).where(and(eq(schema.votes.postId, p.id), eq(schema.votes.userId, u.id)));
  if (have && have.option === option) await d.delete(schema.votes).where(and(eq(schema.votes.postId, p.id), eq(schema.votes.userId, u.id)));
  else if (have) await d.update(schema.votes).set({ option }).where(and(eq(schema.votes.postId, p.id), eq(schema.votes.userId, u.id)));
  else await d.insert(schema.votes).values({ postId: p.id, userId: u.id, option });
  go(String(fd.get('back') || `/g/${p.groupId}`));
}

export async function report(fd: FormData) {
  const { u, p, g, d } = await postAndMember(String(fd.get('postId')));
  const reason = ['Spam', 'Harassment', 'Not a classmate', 'Something else'].includes(String(fd.get('reason'))) ? String(fd.get('reason')) : 'Something else';
  await d.insert(schema.reports).values({ postId: p.id, userId: u.id, reason });
  for (const a of await admins(g.id)) await notify(a.id, `A post in ${g.name} was reported`, `/g/${g.id}/admin`);
  go(`/p/${p.id}?m=${encodeURIComponent('Reported to the group admins. Thanks for keeping the group safe.')}`);
}

export async function candle(fd: FormData) {
  const { p, d } = await postAndMember(String(fd.get('postId')));
  await d.update(schema.posts).set({ candles: sql`${schema.posts.candles} + 1` }).where(eq(schema.posts.id, p.id));
  go(`/p/${p.id}?lit=1`);
}

export async function deletePost(fd: FormData) {
  const { u, p, d } = await postAndMember(String(fd.get('postId')));
  if (p.userId !== u.id) go(`/p/${p.id}`);
  await d.update(schema.posts).set({ removedAt: new Date() }).where(eq(schema.posts.id, p.id));
  go(`/g/${p.groupId}`);
}

/* ---------- board ---------- */
export async function createBoard(fd: FormData) {
  const { u, g } = await memberOf(String(fd.get('groupId')));
  const type = (BOARD_TYPES as readonly string[]).includes(String(fd.get('type'))) ? String(fd.get('type')) : 'Offering';
  const title = clean(fd.get('title'), 140);
  if (!title) go(`/g/${g.id}/new?kind=board`, 'Add a headline.');
  const d = await db();
  const [c] = await d
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.boardItems)
    .where(and(eq(schema.boardItems.userId, u.id), sql`${schema.boardItems.createdAt} > now() - interval '1 day'`));
  if ((c?.n ?? 0) >= 5) go(`/g/${g.id}/new?kind=board`, 'You can post 5 board items a day.');
  await d.insert(schema.boardItems).values({ groupId: g.id, userId: u.id, type, title, body: clean(fd.get('body'), 3000) });
  go(`/g/${g.id}?t=board`);
}

/* ---------- events ---------- */
export async function createEvent(fd: FormData) {
  const { u, g } = await memberOf(String(fd.get('groupId')));
  const back = `/g/${g.id}/new?kind=event`;
  const title = clean(fd.get('title'), 120);
  const date = clean(fd.get('date'), 10);
  const time = clean(fd.get('time'), 5) || '19:00';
  if (!title) go(back, 'Give it a name.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) go(back, 'Pick a date.');
  // Times are entered in Eastern time for now.
  const startsAt = new Date(`${date}T${time}:00-05:00`);
  const price = Math.round(Number(String(fd.get('price') || '').replace(/[^0-9.]/g, '')) * 100) || null;
  const cap = Number(fd.get('capacity')) || null;
  if (fd.get('tix') === 'on' && !(price && cap)) go(back, 'Add a ticket price and a capacity.');
  const d = await db();
  const [e] = await d
    .insert(schema.events)
    .values({
      groupId: g.id,
      createdBy: u.id,
      title,
      startsAt,
      location: clean(fd.get('location'), 200) || null,
      details: clean(fd.get('details'), 3000) || null,
      priceCents: fd.get('tix') === 'on' ? price : null,
      capacity: fd.get('tix') === 'on' ? cap : null,
      includes: clean(fd.get('includes'), 200) || null,
      refundDays: Number(fd.get('refund') ?? 30),
    })
    .returning();
  await d.insert(schema.posts).values({ groupId: g.id, userId: u.id, kind: 'event', eventId: e.id, title, body: price ? `Tickets are on sale: ${title}.` : `New event: ${title}. RSVP inside.` });
  if (!price) await d.insert(schema.rsvps).values({ eventId: e.id, userId: u.id, status: 'Going' });
  go(`/e/${e.id}`);
}

export async function rsvp(fd: FormData) {
  const u = await requireUser();
  const d = await db();
  const [e] = await d.select().from(schema.events).where(eq(schema.events.id, String(fd.get('eventId'))));
  if (!e) go('/home');
  const g = await getGroup(e.groupId);
  if (!(await access(u, g!)).member) go(`/g/${e.groupId}`);
  const status = ['Going', 'Maybe', 'Can’t go'].includes(String(fd.get('status'))) ? String(fd.get('status')) : 'Going';
  await d
    .insert(schema.rsvps)
    .values({ eventId: e.id, userId: u.id, status })
    .onConflictDoUpdate({ target: [schema.rsvps.eventId, schema.rsvps.userId], set: { status } });
  if (e.createdBy && e.createdBy !== u.id && status === 'Going') await notify(e.createdBy, `${first(u.name)} is going to ${e.title}`, `/e/${e.id}`);
  go(`/e/${e.id}`);
}

/* ---------- photos ---------- */
export async function uploadPhotos(fd: FormData) {
  const { u, g } = await memberOf(String(fd.get('groupId')));
  const d = await db();
  let albumId = String(fd.get('albumId') || '');
  const title = clean(fd.get('newAlbum'), 60);
  if (!albumId || title) {
    const [al] = await d.insert(schema.albums).values({ groupId: g.id, title: title || 'Old photos', kind: fd.get('pair') === 'on' ? 'pairs' : 'photos', createdBy: u.id }).returning();
    albumId = al.id;
  }
  const [al] = await d.select().from(schema.albums).where(and(eq(schema.albums.id, albumId), eq(schema.albums.groupId, g.id)));
  if (!al) go(`/g/${g.id}?t=photos`);
  const fs = files(fd, 'photos');
  if (al.kind === 'pairs') {
    if (fs.length < 2) go(`/g/${g.id}?t=photos`, 'Choose two photos: then, and now.');
    const pairId = crypto.randomUUID();
    await savePhoto(fs[0], { userId: u.id, groupId: g.id, albumId, pairId, pairSide: 'then', caption: clean(fd.get('caption'), 140) || null });
    await savePhoto(fs[1], { userId: u.id, groupId: g.id, albumId, pairId, pairSide: 'now', caption: clean(fd.get('caption'), 140) || null });
  } else for (const f of fs.slice(0, 30)) await savePhoto(f, { userId: u.id, groupId: g.id, albumId, caption: clean(fd.get('caption'), 140) || null });
  go(`/g/${g.id}?t=photos`);
}

export async function tagPhoto(fd: FormData) {
  const u = await requireUser();
  const d = await db();
  const [ph] = await d.select().from(schema.photos).where(eq(schema.photos.id, String(fd.get('photoId'))));
  if (!ph?.groupId) go('/home');
  const g = await getGroup(ph.groupId!);
  if (!(await access(u, g!)).member) go('/home');
  const who = String(fd.get('userId'));
  if (fd.get('remove') === '1') {
    if (who === u.id || ph.userId === u.id) await d.delete(schema.photoTags).where(and(eq(schema.photoTags.photoId, ph.id), eq(schema.photoTags.userId, who)));
  } else if (who) {
    await d.insert(schema.photoTags).values({ photoId: ph.id, userId: who, taggedBy: u.id }).onConflictDoNothing();
    if (who !== u.id) await notify(who, `${first(u.name)} tagged you in a photo in ${g!.name}`, `/photo/${ph.id}`);
  }
  go(`/photo/${ph.id}`);
}

/* ---------- group chats from a photo, thread or event ---------- */
export async function chatFrom(fd: FormData) {
  const u = await requireUser();
  const d = await db();
  const kind = String(fd.get('kind'));
  const id = String(fd.get('id'));
  let people: string[] = [];
  let title = 'Group chat';
  let origin = '';
  if (kind === 'photo') {
    const [ph] = await d.select().from(schema.photos).where(eq(schema.photos.id, id));
    if (!ph?.groupId || !(await access(u, (await getGroup(ph.groupId))!)).member) go('/home');
    people = (await d.select().from(schema.photoTags).where(eq(schema.photoTags.photoId, id))).map((t) => t.userId);
    title = ph.caption || 'Photo chat';
    origin = 'Everyone tagged in a photo';
  } else if (kind === 'thread') {
    const [p] = await d.select().from(schema.posts).where(eq(schema.posts.id, id));
    if (!p || !(await access(u, (await getGroup(p.groupId))!)).member) go('/home');
    people = [p.userId!, ...(await d.select().from(schema.replies).where(eq(schema.replies.postId, id))).map((r) => r.userId!)].filter(Boolean);
    title = p.title || 'Thread chat';
    origin = 'Everyone in a thread';
  } else if (kind === 'event') {
    const [e] = await d.select().from(schema.events).where(eq(schema.events.id, id));
    if (!e || !(await access(u, (await getGroup(e.groupId))!)).member) go('/home');
    people = (await d.select().from(schema.rsvps).where(and(eq(schema.rsvps.eventId, id), eq(schema.rsvps.status, 'Going'), isNull(schema.rsvps.refundedAt)))).map((r) => r.userId);
    title = `${e.title}: ${clean(fd.get('label'), 40) || 'Everyone going'}`;
    origin = `Side chat for ${e.title}. Closes a week after the event.`;
  }
  people = [...new Set(people.filter((p) => p && p !== u.id))];
  if (!people.length) go('/inbox', 'No one else to chat with yet.');
  const cid = await groupChat(u.id, people, title, origin);
  for (const p of people) await notify(p, `${first(u.name)} started a chat: ${title}`, `/c/${cid}`);
  go(`/c/${cid}`);
}

export async function markAllRead() {
  const u = await requireUser();
  const d = await db();
  await d.update(schema.notifications).set({ readAt: new Date() }).where(and(eq(schema.notifications.userId, u.id), isNull(schema.notifications.readAt)));
  go('/notifications');
}

export async function openNotification(fd: FormData) {
  const u = await requireUser();
  const d = await db();
  const [n] = await d.select().from(schema.notifications).where(and(eq(schema.notifications.id, String(fd.get('id'))), eq(schema.notifications.userId, u.id)));
  if (!n) go('/notifications');
  await d.update(schema.notifications).set({ readAt: new Date() }).where(eq(schema.notifications.id, n.id));
  go(n.href.startsWith('/') ? n.href : '/home');
}

