import 'server-only';
import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { newToken } from '@/lib/auth/crypto';
import { sendEmail } from '@/lib/email';
import { appUrl } from '@/lib/env';
import type { User } from '@/lib/auth/session';

export type Group = typeof schema.groups.$inferSelect;
export type Place = typeof schema.places.$inferSelect;
export type Membership = typeof schema.memberships.$inferSelect;

export const first = (n?: string | null) => (n || '').trim().split(/\s+/)[0] || 'Someone';
export const yy = (y?: number | null) => (y ? `’${String(y).slice(-2)}` : '');
export const clean = (s: unknown, max = 2000) => String(s ?? '').trim().slice(0, max);

export function ago(d: Date | string | null | undefined): string {
  if (!d) return '';
  const t = typeof d === 'string' ? new Date(d) : d;
  const s = (Date.now() - t.getTime()) / 1000;
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 172800) return 'Yesterday';
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`;
  return t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function fmtWhen(d: Date): string {
  return (
    d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }) +
    ' • ' +
    d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })
  );
}

export const money = (c: number) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 });

export async function getGroup(id: string): Promise<Group | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const d = await db();
  const [g] = await d.select().from(schema.groups).where(eq(schema.groups.id, id));
  return g ?? null;
}

export async function getPlace(id: string | null | undefined): Promise<Place | null> {
  if (!id) return null;
  const d = await db();
  const [p] = await d.select().from(schema.places).where(eq(schema.places.id, id));
  return p ?? null;
}

export async function membership(userId: string, groupId: string): Promise<Membership | null> {
  const d = await db();
  const [m] = await d
    .select()
    .from(schema.memberships)
    .where(and(eq(schema.memberships.userId, userId), eq(schema.memberships.groupId, groupId)));
  return m ?? null;
}

export async function isPlaceAdmin(userId: string, placeId: string | null) {
  if (!placeId) return false;
  const d = await db();
  const [r] = await d
    .select()
    .from(schema.placeAdmins)
    .where(and(eq(schema.placeAdmins.userId, userId), eq(schema.placeAdmins.placeId, placeId)));
  return Boolean(r);
}

/** Root group of a nested chain (class group above circles). */
export async function rootOf(g: Group): Promise<Group> {
  let cur = g;
  for (let i = 0; i < 8 && cur.parentId; i++) {
    const p = await getGroup(cur.parentId);
    if (!p) break;
    cur = p;
  }
  return cur;
}

/** What a user may do in a group. Circles are visible to the parent's members; content is for members. */
export async function access(user: User, g: Group) {
  const m = await membership(user.id, g.id);
  const member = m?.status === 'active';
  const admin = (member && m!.role === 'admin') || (await isPlaceAdmin(user.id, g.placeId));
  let canView = member;
  let canJoin = false;
  if (!member && g.parentId) {
    const pm = await membership(user.id, g.parentId);
    canJoin = pm?.status === 'active';
  }
  // Courses are open to anyone who belongs to a group at the same school.
  if (!member && g.kind === 'course' && g.placeId && g.joinRule !== 'admin') canJoin = await belongsToPlace(user.id, g.placeId);
  return { m, member, admin, canView, canJoin, requested: m?.status === 'requested' };
}

export async function belongsToPlace(userId: string, placeId: string) {
  const d = await db();
  const [r] = await d
    .select({ id: schema.memberships.groupId })
    .from(schema.memberships)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.memberships.groupId))
    .where(and(eq(schema.memberships.userId, userId), eq(schema.memberships.status, 'active'), eq(schema.groups.placeId, placeId)))
    .limit(1);
  return Boolean(r);
}

export async function facultyAt(userId: string, placeId: string | null) {
  if (!placeId) return null;
  const d = await db();
  const [f] = await d.select().from(schema.faculty).where(and(eq(schema.faculty.userId, userId), eq(schema.faculty.placeId, placeId)));
  return f ?? null;
}

export async function myGroupIds(userId: string): Promise<string[]> {
  const d = await db();
  const rows = await d
    .select({ id: schema.memberships.groupId })
    .from(schema.memberships)
    .where(and(eq(schema.memberships.userId, userId), eq(schema.memberships.status, 'active')));
  return rows.map((r) => r.id);
}

export async function myGroups(userId: string) {
  const d = await db();
  return d
    .select({ g: schema.groups, m: schema.memberships, place: schema.places })
    .from(schema.memberships)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.memberships.groupId))
    .leftJoin(schema.places, eq(schema.places.id, schema.groups.placeId))
    .where(and(eq(schema.memberships.userId, userId), eq(schema.memberships.status, 'active')))
    .orderBy(schema.groups.createdAt);
}

export async function memberCount(groupId: string) {
  const d = await db();
  const [r] = await d
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.memberships)
    .where(and(eq(schema.memberships.groupId, groupId), eq(schema.memberships.status, 'active')));
  return r?.n ?? 0;
}

export async function children(groupId: string) {
  const d = await db();
  const rows = await d.select().from(schema.groups).where(eq(schema.groups.parentId, groupId)).orderBy(schema.groups.createdAt);
  const out = [];
  for (const g of rows) out.push({ ...g, count: await memberCount(g.id) });
  return out;
}

export async function admins(groupId: string) {
  const d = await db();
  return d
    .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email })
    .from(schema.memberships)
    .innerJoin(schema.users, eq(schema.users.id, schema.memberships.userId))
    .where(and(eq(schema.memberships.groupId, groupId), eq(schema.memberships.role, 'admin'), eq(schema.memberships.status, 'active')));
}

export function displayName(g: Group, place?: Place | null) {
  return g.name || (place ? `${place.short} ${yy(g.classYear)}` : 'Group');
}

export async function notify(userId: string, text: string, href: string) {
  const d = await db();
  await d.insert(schema.notifications).values({ userId, text, href });
}

/** In-app notification plus a short email (direct things only: messages, asks, approvals). */
export async function notifyAndEmail(userId: string, text: string, href: string) {
  await notify(userId, text, href);
  const d = await db();
  const [u] = await d.select().from(schema.users).where(eq(schema.users.id, userId));
  if (!u) return;
  const [out] = await d.select().from(schema.optOuts).where(eq(schema.optOuts.contact, u.email));
  if (out) return;
  await sendEmail(u.email, text, `${text}\n\nOpen Homeroom: ${appUrl()}${href}\n\nChange what we email you: ${appUrl()}/settings`);
}

export const newGroupToken = () => newToken().slice(0, 12);

/* ---------- names ---------- */
const NAME_RX = /^[A-Za-zÀ-ɏ'’.\- ]{3,60}$/;
export function parseNames(txt: string): { name: string; thenName?: string }[] {
  const seen = new Set<string>();
  const out: { name: string; thenName?: string }[] = [];
  for (const raw of txt.split(/[\r\n;]+/)) {
    let line = raw.split(',')[0].replace(/^"|"$/g, '').trim();
    let thenName: string | undefined;
    const m = line.match(/^(.*?)\s*\((.*?)\)\s*$/);
    if (m) {
      line = m[1].trim();
      thenName = m[2].trim();
    }
    if (!NAME_RX.test(line) || line.split(/\s+/).length < 2 || /^(first|name|last|full)\b/i.test(line)) continue;
    const k = line.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ name: line, thenName });
    if (out.length >= 400) break;
  }
  return out;
}

/** Match a roster name to existing users: by current name or name back then. */
export async function matchUser(name: string, thenName?: string | null) {
  const d = await db();
  const n = name.toLowerCase();
  const t = (thenName || '').toLowerCase();
  const [u] = await d
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(
      or(
        sql`lower(${schema.users.name}) = ${n}`,
        sql`lower(coalesce(${schema.users.thenName},'')) = ${n}`,
        t ? sql`lower(${schema.users.name}) = ${t}` : sql`false`
      )
    )
    .limit(1);
  return u?.id ?? null;
}

/* ---------- inbox ---------- */
export async function dmWith(a: string, b: string): Promise<string> {
  const d = await db();
  const key = [a, b].sort().join(':');
  const [c] = await d.select().from(schema.conversations).where(eq(schema.conversations.dmKey, key));
  if (c) return c.id;
  const [n] = await d.insert(schema.conversations).values({ kind: 'dm', dmKey: key }).returning();
  await d.insert(schema.convMembers).values([
    { conversationId: n.id, userId: a, lastReadAt: new Date() },
    { conversationId: n.id, userId: b },
  ]);
  return n.id;
}

export async function groupChat(creator: string, people: string[], title: string, origin: string): Promise<string> {
  const d = await db();
  const ids = [...new Set([creator, ...people])].slice(0, 13);
  const [n] = await d.insert(schema.conversations).values({ kind: 'group', title, origin }).returning();
  await d.insert(schema.convMembers).values(ids.map((u) => ({ conversationId: n.id, userId: u, lastReadAt: u === creator ? new Date() : null })));
  return n.id;
}

export async function postMessage(conversationId: string, userId: string, body: string, label?: string | null) {
  const d = await db();
  await d.insert(schema.messages).values({ conversationId, userId, body, label: label || null });
  await d.update(schema.conversations).set({ lastAt: new Date() }).where(eq(schema.conversations.id, conversationId));
  await d
    .update(schema.convMembers)
    .set({ lastReadAt: new Date() })
    .where(and(eq(schema.convMembers.conversationId, conversationId), eq(schema.convMembers.userId, userId)));
}

export async function unreadCount(userId: string) {
  const d = await db();
  const [r] = await d.execute<{ n: number }>(sql`
    select count(distinct m.conversation_id)::int as n from conv_members cm
    join messages m on m.conversation_id = cm.conversation_id
    where cm.user_id = ${userId} and m.user_id is distinct from ${userId}
      and (cm.last_read_at is null or m.created_at > cm.last_read_at)`).then((r) => (Array.isArray(r) ? r : ((r as { rows: { n: number }[] }).rows ?? [])));
  return r?.n ?? 0;
}

export async function newNotifCount(userId: string) {
  const d = await db();
  const [r] = await d
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.notifications)
    .where(and(eq(schema.notifications.userId, userId), isNull(schema.notifications.readAt)));
  return r?.n ?? 0;
}

/** Users who share at least one active group with this user. */
export async function sharesGroup(a: string, b: string) {
  if (a === b) return true;
  const d = await db();
  const r = await d.execute(sql`
    select 1 from memberships x join memberships y on x.group_id = y.group_id
    where x.user_id = ${a} and y.user_id = ${b} and x.status='active' and y.status='active' limit 1`);
  const rows = Array.isArray(r) ? r : ((r as { rows: unknown[] }).rows ?? []);
  return rows.length > 0;
}

/** Dating is off if any shared official group is at a place that turned it off. */
export async function datingAllowed(a: string, b: string) {
  const d = await db();
  const r = await d.execute(sql`
    select 1 from memberships x join memberships y on x.group_id = y.group_id
    join groups g on g.id = x.group_id join places p on p.id = g.place_id
    where x.user_id = ${a} and y.user_id = ${b} and g.official and p.no_dating limit 1`);
  const rows = Array.isArray(r) ? r : ((r as { rows: unknown[] }).rows ?? []);
  return rows.length === 0;
}

export async function usersByIds(ids: string[]) {
  if (!ids.length) return [];
  const d = await db();
  return d.select().from(schema.users).where(inArray(schema.users.id, ids));
}

export async function recentPosts(groupId: string, limit = 40) {
  const d = await db();
  return d
    .select({ p: schema.posts, u: { id: schema.users.id, name: schema.users.name, photoId: schema.users.photoId } })
    .from(schema.posts)
    .leftJoin(schema.users, eq(schema.users.id, schema.posts.userId))
    .where(and(eq(schema.posts.groupId, groupId), isNull(schema.posts.removedAt), isNull(schema.posts.topicId)))
    .orderBy(desc(schema.posts.createdAt))
    .limit(limit);
}

export const PLACE_KIND_LIST: string[] = ['School', 'Camp', 'Team', 'Company', 'Youth group', 'Other'];
export const LIFE_TYPES = ['New job', 'Wedding', 'New baby', 'Moved', 'Retired', 'In memory'];
