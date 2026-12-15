'use server';

import { and, eq, gte, ilike, isNull, or, sql } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db, schema } from '@/lib/db';
import { requireUser } from '@/lib/auth/session';
import { newToken } from '@/lib/auth/crypto';
import { sendEmail } from '@/lib/email';
import { appUrl } from '@/lib/env';
import { optOutUrl } from '@/lib/optout';
import { files, savePhoto } from '@/lib/files';
import { namesFromPage } from '@/lib/ocr';
import { access, admins, clean, first, getGroup, getPlace, isPlaceAdmin, matchUser, newGroupToken, notify, notifyAndEmail, parseNames, yy, PLACE_KIND_LIST } from '@/lib/hr';

const go = (path: string, e?: string) => redirect(e ? `${path}${path.includes('?') ? '&' : '?'}e=${encodeURIComponent(e)}` : path);

/* ---------- places ---------- */
export async function searchPlaces(q: string) {
  await requireUser();
  const t = clean(q, 80);
  if (t.length < 2) return [];
  const d = await db();
  const like = `%${t}%`;
  const rows = await d
    .select()
    .from(schema.places)
    .where(or(ilike(schema.places.name, like), ilike(schema.places.short, like), ilike(schema.places.city, like)))
    .limit(20);
  const out = [];
  for (const p of rows) {
    const [c] = await d.select({ n: sql<number>`count(*)::int` }).from(schema.groups).where(and(eq(schema.groups.placeId, p.id), isNull(schema.groups.parentId)));
    out.push({ id: p.id, name: p.name, city: p.city, state: p.state, kind: p.kind, groups: c?.n ?? 0 });
  }
  return out;
}

export async function addPlace(fd: FormData) {
  const u = await requireUser();
  const name = clean(fd.get('name'), 120);
  const city = clean(fd.get('city'), 60);
  const state = clean(fd.get('state'), 2).toUpperCase();
  const kind = PLACE_KIND_LIST.includes(String(fd.get('kind'))) ? String(fd.get('kind')) : 'School';
  if (name.length < 3) go('/start?add=1', 'Add the full name.');
  if (!city) go('/start?add=1', 'Add the town or city, so classmates find the right one.');
  if (!/^[A-Z]{2}$/.test(state)) go('/start?add=1', 'Use the two-letter state, e.g. NY.');
  const d = await db();
  const [dup] = await d
    .select()
    .from(schema.places)
    .where(and(sql`lower(${schema.places.name}) = ${name.toLowerCase()}`, sql`lower(${schema.places.city}) = ${city.toLowerCase()}`));
  if (dup) go(`/start?place=${dup.id}`);
  const short = name.replace(/\s+(High School|School|Academy)$/i, '') || name;
  const [p] = await d.insert(schema.places).values({ name, short, city, state, kind, createdBy: u.id }).returning();
  go(`/start?place=${p.id}`);
}

/** Start a class (or alumni) group at a place, unless one exists for that year. */
export async function startGroup(fd: FormData) {
  const u = await requireUser();
  const place = await getPlace(String(fd.get('placeId')));
  if (!place) go('/start', 'Pick a place first.');
  const yearRaw = clean(fd.get('year'), 9);
  const year = /^\d{4}$/.test(yearRaw) ? Number(yearRaw) : null;
  if (place!.kind === 'School' && !year) go(`/start?place=${place!.id}`, 'Enter your class year.');
  const d = await db();
  if (year) {
    const [have] = await d
      .select()
      .from(schema.groups)
      .where(and(eq(schema.groups.placeId, place!.id), eq(schema.groups.classYear, year), eq(schema.groups.kind, 'class')));
    if (have) go(`/start?place=${place!.id}&year=${year}`);
  }
  const name = year ? `${place!.short} ${yy(year)}` : `${place!.short} alumni`;
  const [g] = await d
    .insert(schema.groups)
    .values({ placeId: place!.id, kind: 'class', name, classYear: year, inviteToken: newGroupToken(), createdBy: u.id })
    .returning();
  await d.insert(schema.memberships).values({ groupId: g.id, userId: u.id, role: 'admin', status: 'active', verified: 'founder' });
  go(`/g/${g.id}/roster?new=1`);
}

export async function requestJoin(fd: FormData) {
  const u = await requireUser();
  const g = await getGroup(String(fd.get('groupId')));
  if (!g) go('/groups');
  const d = await db();
  const a = await access(u, g!);
  if (!a.m) {
    // Yearbook match lets people straight in under the default rule.
    const [hit] = await d
      .select()
      .from(schema.rosterNames)
      .where(and(eq(schema.rosterNames.groupId, g!.id), or(sql`lower(${schema.rosterNames.name}) = ${u.name.toLowerCase()}`, u.thenName ? sql`lower(${schema.rosterNames.name}) = ${u.thenName.toLowerCase()}` : sql`false`)));
    const active = g!.joinRule === 'link' || (g!.joinRule === 'match' && Boolean(hit)) || a.canJoin;
    await d.insert(schema.memberships).values({ groupId: g!.id, userId: u.id, status: active ? 'active' : 'requested', verified: hit ? 'yearbook' : null });
    if (!active) for (const ad of await admins(g!.id)) await notify(ad.id, `${u.name} asked to join ${g!.name}`, `/g/${g!.id}/admin`);
  }
  revalidatePath('/', 'layout');
  go(`/g/${g!.id}`);
}

export async function leaveGroup(fd: FormData) {
  const u = await requireUser();
  const gid = String(fd.get('groupId'));
  const d = await db();
  await d.delete(schema.memberships).where(and(eq(schema.memberships.groupId, gid), eq(schema.memberships.userId, u.id)));
  go('/groups');
}

/* ---------- circles ---------- */
export async function createCircle(fd: FormData) {
  const u = await requireUser();
  const parent = await getGroup(String(fd.get('parentId')));
  if (!parent) go('/groups');
  const a = await access(u, parent!);
  if (!a.member) go(`/g/${parent!.id}`);
  const name = clean(fd.get('name'), 60);
  const back = `/g/${parent!.id}/circle`;
  if (name.length < 2) go(back, 'Name the circle.');
  const d = await db();
  const [dup] = await d
    .select()
    .from(schema.groups)
    .where(and(eq(schema.groups.parentId, parent!.id), sql`lower(${schema.groups.name}) = ${name.toLowerCase()}`));
  if (dup) go(`/g/${dup.id}`);
  const kind = fd.get('yearbook') === 'on' ? 'yearbook' : 'circle';
  const [g] = await d
    .insert(schema.groups)
    .values({
      placeId: parent!.placeId,
      parentId: parent!.id,
      kind,
      name,
      about: clean(fd.get('about'), 300) || null,
      joinRule: fd.get('open') === '0' ? 'admin' : 'link',
      yearbookPage: Number(fd.get('page')) || null,
      inviteToken: newGroupToken(),
      createdBy: u.id,
    })
    .returning();
  await d.insert(schema.memberships).values({ groupId: g.id, userId: u.id, role: 'admin', status: 'active' });
  for (const id of fd.getAll('invite').map(String).slice(0, 50)) {
    await notify(id, `${u.name} invited you to the ${name} circle in ${parent!.name}`, `/g/${g.id}`);
  }
  go(`/g/${g.id}`);
}

/* ---------- admin ---------- */
async function adminOnly(groupId: string) {
  const u = await requireUser();
  const g = await getGroup(groupId);
  if (!g) go('/groups');
  const a = await access(u, g!);
  if (!a.admin) go(`/g/${groupId}`);
  return { u, g: g! };
}

export async function decideRequest(fd: FormData) {
  const { g } = await adminOnly(String(fd.get('groupId')));
  const uid = String(fd.get('userId'));
  const d = await db();
  if (fd.get('yes') === '1') {
    await d.update(schema.memberships).set({ status: 'active', verified: 'admin' }).where(and(eq(schema.memberships.groupId, g.id), eq(schema.memberships.userId, uid)));
    await notifyAndEmail(uid, `You’re in ${g.name}`, `/g/${g.id}`);
  } else {
    await d.delete(schema.memberships).where(and(eq(schema.memberships.groupId, g.id), eq(schema.memberships.userId, uid)));
  }
  go(`/g/${g.id}/admin`);
}

export async function vouch(fd: FormData) {
  const u = await requireUser();
  const g = await getGroup(String(fd.get('groupId')));
  const uid = String(fd.get('userId'));
  if (!g) go('/groups');
  const a = await access(u, g!);
  if (!a.member) go(`/g/${g!.id}`);
  const d = await db();
  const active = g!.joinRule !== 'admin';
  await d
    .update(schema.memberships)
    .set({ vouchedBy: u.id, verified: 'vouched', status: active ? 'active' : 'requested' })
    .where(and(eq(schema.memberships.groupId, g!.id), eq(schema.memberships.userId, uid)));
  if (active) await notifyAndEmail(uid, `${first(u.name)} vouched for you. You’re in ${g!.name}`, `/g/${g!.id}`);
  go(`/g/${g!.id}/members`);
}

export async function setJoinRule(fd: FormData) {
  const { g } = await adminOnly(String(fd.get('groupId')));
  const rule = String(fd.get('rule'));
  if (!['match', 'admin', 'link'].includes(rule)) go(`/g/${g.id}/admin`);
  const d = await db();
  await d.update(schema.groups).set({ joinRule: rule }).where(eq(schema.groups.id, g.id));
  go(`/g/${g.id}/admin`);
}

export async function memberAction(fd: FormData) {
  const { u, g } = await adminOnly(String(fd.get('groupId')));
  const uid = String(fd.get('userId'));
  const what = String(fd.get('what'));
  const d = await db();
  const where = and(eq(schema.memberships.groupId, g.id), eq(schema.memberships.userId, uid));
  if (what === 'remove' && uid !== u.id) await d.delete(schema.memberships).where(where);
  if (what === 'admin') await d.update(schema.memberships).set({ role: 'admin' }).where(where);
  if (what === 'stepdown') {
    const [c] = await d.select({ n: sql<number>`count(*)::int` }).from(schema.memberships).where(and(eq(schema.memberships.groupId, g.id), eq(schema.memberships.role, 'admin')));
    if ((c?.n ?? 0) < 2) go(`/g/${g.id}/admin`, 'Add another admin before you step down.');
    await d.update(schema.memberships).set({ role: 'member' }).where(and(eq(schema.memberships.groupId, g.id), eq(schema.memberships.userId, u.id)));
    go(`/g/${g.id}`);
  }
  go(`/g/${g.id}/admin`);
}

export async function resolveReport(fd: FormData) {
  const { g } = await adminOnly(String(fd.get('groupId')));
  const pid = String(fd.get('postId'));
  const d = await db();
  if (fd.get('remove') === '1') await d.update(schema.posts).set({ removedAt: new Date() }).where(and(eq(schema.posts.id, pid), eq(schema.posts.groupId, g.id)));
  await d.update(schema.reports).set({ resolvedAt: new Date() }).where(eq(schema.reports.postId, pid));
  go(`/g/${g.id}/admin`);
}

export async function setHour(fd: FormData) {
  const { g } = await adminOnly(String(fd.get('groupId')));
  const d = await db();
  await d.update(schema.groups).set({ hourWhen: clean(fd.get('when'), 60) || null }).where(eq(schema.groups.id, g.id));
  go(`/g/${g.id}/admin`);
}

/* ---------- roster: yearbook pages, class lists, typed names ---------- */
export async function addRoster(fd: FormData) {
  const u = await requireUser();
  const g = await getGroup(String(fd.get('groupId')));
  if (!g) go('/groups');
  const a = await access(u, g!);
  if (!a.member) go(`/g/${g!.id}`);
  const d = await db();
  let names = parseNames(clean(fd.get('names'), 40000));
  for (const f of files(fd, 'list')) if (/\.(csv|txt)$/i.test(f.name) || /^text\//.test(f.type)) names = names.concat(parseNames(await f.text()));
  // Yearbook pages: keep them in the group's Yearbook album and read the names when reading is on.
  const pages = files(fd, 'pages').filter((f) => /^image\//.test(f.type));
  let read = 0;
  if (pages.length) {
    let [album] = await d.select().from(schema.albums).where(and(eq(schema.albums.groupId, g!.id), eq(schema.albums.kind, 'yearbook')));
    if (!album) [album] = await d.insert(schema.albums).values({ groupId: g!.id, title: 'Yearbook', kind: 'yearbook', createdBy: u.id }).returning();
    for (const f of pages.slice(0, 40)) {
      const id = await savePhoto(f, { userId: u.id, groupId: g!.id, albumId: album.id, caption: 'Yearbook page' });
      if (!id) continue;
      const [row] = await d.select().from(schema.photos).where(eq(schema.photos.id, id));
      const found = await namesFromPage(row.data, row.mime);
      read += found.length;
      names = names.concat(found);
    }
  }
  const existing = new Set(
    (await d.select({ n: schema.rosterNames.name }).from(schema.rosterNames).where(eq(schema.rosterNames.groupId, g!.id))).map((r) => r.n.toLowerCase())
  );
  let added = 0;
  for (const n of names) {
    if (existing.has(n.name.toLowerCase())) continue;
    existing.add(n.name.toLowerCase());
    const userId = await matchUser(n.name, n.thenName);
    await d.insert(schema.rosterNames).values({ groupId: g!.id, name: n.name, thenName: n.thenName || null, userId });
    added++;
  }
  const msg = pages.length && !read ? `Saved ${pages.length} page${pages.length > 1 ? 's' : ''}. Reading names from photos turns on once it’s connected; type or paste names meanwhile.` : `Added ${added} name${added === 1 ? '' : 's'}.`;
  go(`/g/${g!.id}/invite?m=${encodeURIComponent(msg)}`);
}

export async function setContact(fd: FormData) {
  const u = await requireUser();
  const g = await getGroup(String(fd.get('groupId')));
  if (!g || !(await access(u, g)).member) go('/groups');
  const d = await db();
  const c = clean(fd.get('contact'), 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c) && !/^\+?[\d\s().-]{10,}$/.test(c)) go(`/g/${g!.id}/invite`, 'Enter an email or a mobile number.');
  await d.update(schema.rosterNames).set({ contact: c }).where(and(eq(schema.rosterNames.id, String(fd.get('rosterId'))), eq(schema.rosterNames.groupId, g!.id)));
  go(`/g/${g!.id}/invite`);
}

/** Invitations: in-app for people already here, email for people with an address. Daily limits keep us out of spam folders. */
export async function sendInvites(fd: FormData) {
  const u = await requireUser();
  const g = await getGroup(String(fd.get('groupId')));
  if (!g) go('/groups');
  const a = await access(u, g!);
  if (!a.member) go(`/g/${g!.id}`);
  const back = `/g/${g!.id}/invite`;
  const ids = fd.getAll('pick').map(String);
  const note = clean(fd.get('note'), 600);
  const sentBy = fd.get('sentBy') === 'us' ? 'us' : 'me';
  if (sentBy === 'us' && !a.m?.verified) go(back, 'Homeroom can send for you once you’re a verified classmate. Send them yourself for now.');
  if (!ids.length) go(back, 'Choose who to invite.');
  const d = await db();
  const newUser = Date.now() - new Date(u.createdAt).getTime() < 7 * 86_400_000;
  const cap = newUser ? 25 : 100;
  const [sent] = await d
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.invites)
    .where(and(eq(schema.invites.invitedBy, u.id), gte(schema.invites.createdAt, new Date(Date.now() - 86_400_000))));
  const left = cap - (sent?.n ?? 0);
  if (ids.length > left) go(back, `Daily limit: you can send ${Math.max(left, 0)} more invitation${left === 1 ? '' : 's'} today.`);
  let count = 0;
  for (const rid of ids) {
    const [r] = await d.select().from(schema.rosterNames).where(and(eq(schema.rosterNames.id, rid), eq(schema.rosterNames.groupId, g!.id)));
    if (!r || r.optedOut) continue;
    const token = newToken().slice(0, 16);
    if (r.userId) {
      await d.insert(schema.invites).values({ token, groupId: g!.id, invitedBy: u.id, name: r.name, contact: null, note, sentBy });
      await notify(r.userId, `${u.name} invited you to ${g!.name}`, `/i/${token}`);
    } else if (r.contact && r.contact.includes('@')) {
      const [out] = await d.select().from(schema.optOuts).where(eq(schema.optOuts.contact, r.contact.toLowerCase()));
      if (out) continue;
      await d.insert(schema.invites).values({ token, groupId: g!.id, invitedBy: u.id, name: r.name, contact: r.contact, note, sentBy });
      await sendEmail(
        r.contact,
        `${u.name} invited you to ${g!.name}`,
        `${note || `${first(u.name)} started a private Homeroom group for ${g!.name}.`}\n\nAccept the invitation: ${appUrl()}/i/${token}\n\n—\nYou got this because ${u.name} invited you. Homeroom doesn’t share your address.\nDon’t want these? ${optOutUrl(appUrl(), r.contact)}`
      );
    } else continue;
    await d.update(schema.rosterNames).set({ invitedAt: new Date() }).where(eq(schema.rosterNames.id, r.id));
    count++;
  }
  if (fd.get('helpFind') === 'on') {
    const left2 = await d
      .select({ name: schema.rosterNames.name })
      .from(schema.rosterNames)
      .where(and(eq(schema.rosterNames.groupId, g!.id), isNull(schema.rosterNames.userId), isNull(schema.rosterNames.contact)))
      .limit(50);
    if (left2.length)
      await d.insert(schema.posts).values({
        groupId: g!.id,
        userId: u.id,
        title: 'Help find classmates',
        body: `${left2.length} people from our class aren’t here yet, including ${left2.slice(0, 5).map((x) => x.name).join(', ')}. If you’re in touch with any of them, tap Invite at the top of the group.`,
      });
  }
  go(`/g/${g!.id}?m=${encodeURIComponent(`${count} invitation${count === 1 ? '' : 's'} sent.`)}`);
}

/* ---------- schools ---------- */
export async function claimPlace(fd: FormData) {
  const u = await requireUser();
  const place = await getPlace(String(fd.get('placeId')));
  if (!place) go('/groups');
  // Real claims are verified by Homeroom staff (school email domain check) before access is granted.
  const d = await db();
  if (!u.isStaff) {
    for (const s of await d.select().from(schema.users).where(eq(schema.users.isStaff, true)))
      await notify(s.id, `${u.name} (${u.email}) asked to claim ${place!.name}: ${clean(fd.get('role'), 80)}, ${clean(fd.get('workEmail'), 120)}`, `/school/${place!.id}?grant=${u.id}`);
    go(`/school/${place!.id}?m=${encodeURIComponent('Request sent. We confirm your school email before you get access.')}`);
  }
  await d.insert(schema.placeAdmins).values({ placeId: place!.id, userId: u.id }).onConflictDoNothing();
  await d.update(schema.places).set({ claimedAt: new Date() }).where(eq(schema.places.id, place!.id));
  go(`/school/${place!.id}`);
}

export async function schoolSettings(fd: FormData) {
  const u = await requireUser();
  const place = await getPlace(String(fd.get('placeId')));
  if (!place || !(await isPlaceAdmin(u.id, place.id))) go('/groups');
  const d = await db();
  await d.update(schema.places).set({ noDating: fd.get('noDating') === 'on' }).where(eq(schema.places.id, place!.id));
  const gs = await d.select({ id: schema.groups.id }).from(schema.groups).where(and(eq(schema.groups.placeId, place!.id), eq(schema.groups.kind, 'class')));
  for (const g of gs) await d.update(schema.groups).set({ official: fd.get(`official:${g.id}`) === 'on' }).where(eq(schema.groups.id, g.id));
  go(`/school/${place!.id}?m=Saved`);
}

/** Homeroom staff approve a school claim after checking the work email. */
export async function grantPlace(fd: FormData) {
  const u = await requireUser();
  if (!u.isStaff) go('/groups');
  const place = await getPlace(String(fd.get('placeId')));
  const userId = String(fd.get('userId'));
  if (!place || !/^[0-9a-f-]{36}$/.test(userId)) go('/groups');
  const d = await db();
  await d.insert(schema.placeAdmins).values({ placeId: place!.id, userId }).onConflictDoNothing();
  await d.update(schema.places).set({ claimedAt: new Date() }).where(eq(schema.places.id, place!.id));
  await notifyAndEmail(userId, `You now manage ${place!.name} on Homeroom`, `/school/${place!.id}`);
  go(`/school/${place!.id}?m=Access granted`);
}
