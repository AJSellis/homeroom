import { notFound, redirect } from 'next/navigation';
import { asc, eq } from 'drizzle-orm';
import { Shell, Back, Av } from '@/components/Shell';
import { PostCard } from '@/components/PostCard';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { access, ago, first, getGroup } from '@/lib/hr';
import { candle, chatFrom, deletePost, reply, report } from '@/lib/actions/content';

export const dynamic = 'force-dynamic';

export default async function Thread({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string; lit?: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await db();
  const [row] = await d
    .select({ p: schema.posts, u: { id: schema.users.id, name: schema.users.name, photoId: schema.users.photoId } })
    .from(schema.posts)
    .leftJoin(schema.users, eq(schema.users.id, schema.posts.userId))
    .where(eq(schema.posts.id, id));
  if (!row || row.p.removedAt) notFound();
  const g = await getGroup(row.p.groupId);
  if (!g || !(await access(u, g)).member) redirect(`/g/${row.p.groupId}`);
  const rs = await d
    .select({ r: schema.replies, name: schema.users.name, photoId: schema.users.photoId })
    .from(schema.replies)
    .leftJoin(schema.users, eq(schema.users.id, schema.replies.userId))
    .where(eq(schema.replies.postId, id))
    .orderBy(asc(schema.replies.createdAt));
  const memorial = row.p.life === 'In memory';
  const others = new Set([row.p.userId, ...rs.map((r) => r.r.userId)].filter((x) => x && x !== u.id));
  const hid = <input type="hidden" name="postId" value={id} />;
  return (
    <Shell>
      <Back href={row.p.topicId ? `/g/${g.id}/forum/${row.p.topicId}` : `/g/${g.id}`}>{row.p.topicId ? `${g.name} forum` : g.name}</Back>
      {memorial ? <div className="eyebrow">In memory</div> : null}
      <h1 className="t1">{memorial ? row.p.who : row.p.title || 'Post'}</h1>
      {sp.m ? <div className="ok">{sp.m}</div> : null}
      <PostCard row={row} me={u.id} back={`/p/${id}`} />
      {memorial ? (
        <form action={candle}>
          {hid}
          <button className="pri" disabled={Boolean(sp.lit)}>{sp.lit ? 'You lit a candle' : 'Light a candle'}</button>
          <p style={{ color: 'var(--mute)', fontSize: 14, margin: '8px 0 0' }}>{row.p.candles} candle{row.p.candles === 1 ? '' : 's'} lit</p>
        </form>
      ) : null}
      {memorial ? <div className="sec"><h3>Memories ({rs.length})</h3></div> : null}
      {rs.map(({ r, name, photoId }) => (
        <article className="post" key={r.id}>
          <Av name={name} photoId={photoId} />
          <div>
            <div className="ph"><b>{r.userId === u.id ? 'You' : first(name)}</b><time>{ago(r.createdAt)}</time></div>
            <p>{r.body}</p>
          </div>
        </article>
      ))}
      {others.size > 1 ? (
        <form action={chatFrom}>
          <input type="hidden" name="kind" value="thread" />
          <input type="hidden" name="id" value={id} />
          <button className="lnk" style={{ fontSize: 14 }}>Start a chat with everyone in this thread</button>
        </form>
      ) : null}
      {row.p.userId !== u.id ? (
        <details style={{ marginTop: 6 }}>
          <summary className="lnk plain" style={{ fontSize: 14 }}>Report this post</summary>
          <form action={report} className="seg" style={{ marginTop: 8 }}>
            {hid}
            {['Spam', 'Harassment', 'Not a classmate', 'Something else'].map((x) => (
              <label key={x}><input type="radio" name="reason" value={x} />{x}</label>
            ))}
            <button className="tg">Send report</button>
          </form>
        </details>
      ) : (
        <form action={deletePost}>{hid}<button className="lnk plain" style={{ fontSize: 14 }}>Delete your post</button></form>
      )}
      <div className="comp">
        <form action={reply}>
          {hid}
          <label className="sr" htmlFor="ri">{memorial ? 'Share a memory' : 'Reply'}</label>
          <input id="ri" name="body" placeholder={memorial ? 'Share a memory…' : 'Reply to this thread…'} autoComplete="off" />
          <button>Send</button>
        </form>
      </div>
    </Shell>
  );
}

