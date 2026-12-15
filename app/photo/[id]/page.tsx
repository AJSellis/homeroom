import { notFound, redirect } from 'next/navigation';
import { and, eq } from 'drizzle-orm';
import { Shell, Back } from '@/components/Shell';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { access, first, getGroup } from '@/lib/hr';
import { chatFrom, tagPhoto } from '@/lib/actions/content';

export const dynamic = 'force-dynamic';

export default async function Photo({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await db();
  const [ph] = await d.select({ id: schema.photos.id, groupId: schema.photos.groupId, caption: schema.photos.caption, userId: schema.photos.userId, pairSide: schema.photos.pairSide }).from(schema.photos).where(eq(schema.photos.id, id));
  if (!ph?.groupId) notFound();
  const g = await getGroup(ph.groupId);
  if (!g || !(await access(u, g)).member) redirect('/home');
  const tags = await d
    .select({ id: schema.users.id, name: schema.users.name })
    .from(schema.photoTags)
    .innerJoin(schema.users, eq(schema.users.id, schema.photoTags.userId))
    .where(eq(schema.photoTags.photoId, id));
  const pool = await d
    .select({ id: schema.users.id, name: schema.users.name })
    .from(schema.memberships)
    .innerJoin(schema.users, eq(schema.users.id, schema.memberships.userId))
    .where(and(eq(schema.memberships.groupId, g.id), eq(schema.memberships.status, 'active')))
    .orderBy(schema.users.name);
  const [by] = ph.userId ? await d.select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, ph.userId)) : [];
  return (
    <Shell>
      <Back href={`/g/${g.id}?t=photos`}>{g.name} photos</Back>
      <img src={`/api/photo/${id}`} alt={ph.caption || 'Photo'} style={{ width: '100%', borderRadius: 10, marginTop: 10 }} />
      <h1 className="t2" style={{ marginTop: 14 }}>{ph.caption || (ph.pairSide === 'then' ? 'Then' : ph.pairSide === 'now' ? 'Now' : 'Photo')}</h1>
      <p className="sub" style={{ margin: '6px 0 0' }}>Shared by {by ? first(by.name) : 'a member'} in {g.name}</p>
      <div className="fl">In this photo</div>
      <div className="seg">
        {tags.length ? (
          tags.map((t) => (
            <form action={tagPhoto} key={t.id}>
              <input type="hidden" name="photoId" value={id} />
              <input type="hidden" name="userId" value={t.id} />
              <input type="hidden" name="remove" value="1" />
              <button className="tg" style={{ color: 'var(--ink)' }} disabled={t.id !== u.id && ph.userId !== u.id}>{t.id === u.id ? 'You ×' : t.name}</button>
            </form>
          ))
        ) : (
          <span style={{ color: 'var(--mute)' }}>No one tagged yet.</span>
        )}
      </div>
      <form action={tagPhoto} className="share" style={{ marginTop: 12 }}>
        <input type="hidden" name="photoId" value={id} />
        <label className="sr" htmlFor="tg">Tag a classmate</label>
        <select id="tg" name="userId" style={{ flex: 1, border: 0, background: 'none', fontSize: 16, minHeight: 40 }}>
          <option value="">Tag a classmate…</option>
          {pool.filter((p) => !tags.some((t) => t.id === p.id)).map((p) => (
            <option key={p.id} value={p.id}>{p.id === u.id ? 'Me' : p.name}</option>
          ))}
        </select>
        <button>Tag</button>
      </form>
      {tags.filter((t) => t.id !== u.id).length ? (
        <form action={chatFrom}>
          <input type="hidden" name="kind" value="photo" />
          <input type="hidden" name="id" value={id} />
          <button className="lnk">Start a chat with everyone in this photo</button>
        </form>
      ) : null}
      <p className="foot">People you tag get a notification and can remove the tag.</p>
    </Shell>
  );
}
