import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { Shell, Back } from '@/components/Shell';
import { Submit } from '@/components/Submit';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { access, ago, first, getGroup } from '@/lib/hr';
import { createThread, pinTopic } from '@/lib/actions/faculty';

export const dynamic = 'force-dynamic';

export default async function Topic({ params, searchParams }: { params: Promise<{ id: string; tid: string }>; searchParams: Promise<{ e?: string }> }) {
  const u = await requireUser();
  const { id, tid } = await params;
  const { e } = await searchParams;
  const g = await getGroup(id);
  if (!g || !/^[0-9a-f-]{36}$/.test(tid)) notFound();
  const a = await access(u, g);
  if (!a.member) redirect(`/g/${id}`);
  const d = await db();
  const [t] = await d.select().from(schema.topics).where(and(eq(schema.topics.id, tid), eq(schema.topics.groupId, id)));
  if (!t) notFound();
  const threads = await d
    .select({
      p: schema.posts,
      name: schema.users.name,
      n: sql<number>`(select count(*)::int from replies r where r.post_id = ${schema.posts.id})`,
    })
    .from(schema.posts)
    .leftJoin(schema.users, eq(schema.users.id, schema.posts.userId))
    .where(and(eq(schema.posts.topicId, tid), isNull(schema.posts.removedAt)))
    .orderBy(desc(schema.posts.createdAt))
    .limit(100);
  return (
    <Shell>
      <Back href={`/g/${id}?t=forum`}>{g.name} forum</Back>
      <div className="gh">
        <div>
          <h1 className="t1" style={{ fontSize: 30 }}>{t.title}</h1>
          {t.about ? <small>{t.about}</small> : null}
        </div>
        {a.admin ? (
          <form action={pinTopic} style={{ paddingTop: 8 }}>
            <input type="hidden" name="groupId" value={id} />
            <input type="hidden" name="topicId" value={tid} />
            <input type="hidden" name="pinned" value={t.pinned ? '0' : '1'} />
            <button className="lnk">{t.pinned ? 'Unpin' : 'Pin'}</button>
          </form>
        ) : null}
      </div>
      {threads.length ? (
        threads.map(({ p, name, n }) => (
          <Link key={p.id} href={`/p/${p.id}`} className="topic">
            <div><b>{p.title}</b><span>{p.userId === u.id ? 'You' : first(name)} • {ago(p.createdAt)}</span></div>
            <em>{n} repl{n === 1 ? 'y' : 'ies'}</em>
          </Link>
        ))
      ) : (
        <div className="empty"><h3>No threads yet</h3><p>Start the first one.</p></div>
      )}
      <form action={createThread} className="card">
        <input type="hidden" name="groupId" value={id} />
        <input type="hidden" name="topicId" value={tid} />
        <label className="fl" htmlFor="th" style={{ marginTop: 0 }}>New thread</label>
        <input className="field" id="th" name="title" placeholder="Title" />
        <textarea className="field" name="body" aria-label="Your post" placeholder="What do you want to talk about?" style={{ marginTop: 8 }} />
        {e ? <div className="err">{e}</div> : null}
        <Submit>Post thread</Submit>
      </form>
    </Shell>
  );
}
