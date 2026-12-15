import Link from 'next/link';
import { and, eq, ilike, inArray, isNull, ne, or } from 'drizzle-orm';
import { Shell, Av } from '@/components/Shell';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { myGroupIds, yy } from '@/lib/hr';

export const dynamic = 'force-dynamic';

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const u = await requireUser();
  const q = ((await searchParams).q || '').trim().slice(0, 80);
  const d = await db();
  const gids = await myGroupIds(u.id);
  let people: { id: string; name: string; photoId: string | null; job: string | null; classYear: number | null }[] = [];
  let posts: { id: string; title: string | null; body: string; groupId: string }[] = [];
  let board: { id: string; title: string; type: string; groupId: string }[] = [];
  if (q.length >= 2 && gids.length) {
    const like = `%${q}%`;
    const mates = d.select({ id: schema.memberships.userId }).from(schema.memberships).where(and(inArray(schema.memberships.groupId, gids), eq(schema.memberships.status, 'active')));
    // Alumni of the same places who chose to be findable
    const myPlaces = d.select({ id: schema.groups.placeId }).from(schema.groups).where(inArray(schema.groups.id, gids));
    const placeGroups = d.select({ id: schema.groups.id }).from(schema.groups).where(inArray(schema.groups.placeId, myPlaces));
    const wide = d.select({ id: schema.memberships.userId }).from(schema.memberships).where(inArray(schema.memberships.groupId, placeGroups));
    people = await d
      .select({ id: schema.users.id, name: schema.users.name, photoId: schema.users.photoId, job: schema.users.job, classYear: schema.users.classYear })
      .from(schema.users)
      .where(
        and(
          ne(schema.users.id, u.id),
          or(ilike(schema.users.name, like), ilike(schema.users.thenName, like), ilike(schema.users.job, like), ilike(schema.users.work, like), ilike(schema.users.city, like)),
          or(inArray(schema.users.id, mates), and(eq(schema.users.wideSearch, true), inArray(schema.users.id, wide)))
        )
      )
      .limit(30);
    posts = await d
      .select({ id: schema.posts.id, title: schema.posts.title, body: schema.posts.body, groupId: schema.posts.groupId })
      .from(schema.posts)
      .where(and(inArray(schema.posts.groupId, gids), isNull(schema.posts.removedAt), or(ilike(schema.posts.body, like), ilike(schema.posts.title, like))))
      .limit(20);
    board = await d
      .select({ id: schema.boardItems.id, title: schema.boardItems.title, type: schema.boardItems.type, groupId: schema.boardItems.groupId })
      .from(schema.boardItems)
      .where(and(inArray(schema.boardItems.groupId, gids), or(ilike(schema.boardItems.title, like), ilike(schema.boardItems.body, like))))
      .limit(20);
  }
  return (
    <Shell>
      <h1 className="t1">Search</h1>
      <form className="share" style={{ marginTop: 14 }}>
        <label className="sr" htmlFor="q">Search</label>
        <input id="q" name="q" defaultValue={q} placeholder="Names, jobs, cities, posts" autoFocus />
        <button>Search</button>
      </form>
      <p style={{ color: 'var(--mute)', fontSize: 14 }}>Searches people in your groups, alumni of your schools who allow it, and posts in your groups.</p>
      {q.length >= 2 ? (
        <>
          <div className="sec"><h3>People ({people.length})</h3></div>
          {people.map((p) => (
            <Link key={p.id} href={`/u/${p.id}`} className="row" style={{ display: 'grid', gridTemplateColumns: '40px minmax(0,1fr)', gap: 12, alignItems: 'center' }}>
              <Av name={p.name} photoId={p.photoId} />
              <div><b>{p.name} {yy(p.classYear)}</b><span>{p.job || ''}</span></div>
            </Link>
          ))}
          {posts.length ? <div className="sec"><h3>Posts</h3></div> : null}
          {posts.map((p) => (
            <Link key={p.id} href={`/p/${p.id}`} className="row"><b>{p.title || p.body.slice(0, 70)}</b><span>{p.title ? p.body.slice(0, 90) : ''}</span></Link>
          ))}
          {board.length ? <div className="sec"><h3>Board</h3></div> : null}
          {board.map((b) => (
            <Link key={b.id} href={`/g/${b.groupId}?t=board`} className="row"><b>{b.title}</b><span>{b.type}</span></Link>
          ))}
        </>
      ) : null}
    </Shell>
  );
}
