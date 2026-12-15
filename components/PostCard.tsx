import Link from 'next/link';
import { eq, sql } from 'drizzle-orm';
import { Av } from '@/components/Shell';
import { db, schema } from '@/lib/db';
import { ago, first } from '@/lib/hr';
import { vote } from '@/lib/actions/content';

type Row = { p: typeof schema.posts.$inferSelect; u: { id: string; name: string; photoId: string | null } | null };

export async function PostCard({ row, me, back }: { row: Row; me: string; back: string }) {
  const { p, u } = row;
  const d = await db();
  const [{ n }] = await d.select({ n: sql<number>`count(*)::int` }).from(schema.replies).where(eq(schema.replies.postId, p.id));
  let poll: React.ReactNode = null;
  if (p.kind === 'poll' && p.poll) {
    const vs = await d.select().from(schema.votes).where(eq(schema.votes.postId, p.id));
    const mine = vs.find((v) => v.userId === me)?.option;
    const tot = vs.length;
    poll = (
      <>
        <div className="poll">
          {p.poll.map((o, i) => {
            const c = vs.filter((v) => v.option === i).length;
            return (
              <form action={vote} key={i}>
                <input type="hidden" name="postId" value={p.id} />
                <input type="hidden" name="option" value={i} />
                <input type="hidden" name="back" value={back} />
                <button className={mine === i ? 'on' : ''} aria-pressed={mine === i}>
                  <i style={{ width: `${tot ? Math.round((c / tot) * 100) : 0}%` }} />
                  <span>{o}</span>
                  <b>{c}</b>
                </button>
              </form>
            );
          })}
        </div>
        <small style={{ color: 'var(--mute)', fontSize: 13 }}>{tot} vote{tot === 1 ? '' : 's'}{mine !== undefined ? ' • You voted' : ' • Tap to vote'}</small>
      </>
    );
  }
  const name = p.userId === me ? 'You' : u?.name ? first(u.name) + (u.name.split(' ')[1] ? ` ${u.name.split(' ')[1][0]}.` : '') : 'Former member';
  return (
    <article className="post">
      <Av name={u?.name} photoId={u?.photoId} />
      <div>
        <div className="ph">
          <b>{name}</b>
          <time>{ago(p.createdAt)}</time>
        </div>
        {p.life ? <div className="life">{p.life}{p.who ? `: ${p.who}` : ''}</div> : null}
        {p.kind === 'poll' ? <p><b>{p.title}</b></p> : <p>{p.body}</p>}
        {p.photoId ? <img className="pimg" src={`/api/photo/${p.photoId}`} alt="" /> : null}
        {poll}
        {p.eventId ? (
          <Link className="lnk" href={`/e/${p.eventId}`}>View event ›</Link>
        ) : p.kind !== 'poll' ? (
          <Link className="lnk" href={`/p/${p.id}`}>{p.life === 'In memory' ? 'Open memorial ›' : n ? `${n} repl${n > 1 ? 'ies' : 'y'} ›` : 'Reply ›'}</Link>
        ) : null}
      </div>
    </article>
  );
}

