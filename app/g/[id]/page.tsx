import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, asc, desc, eq, gte, inArray } from 'drizzle-orm';
import { Shell } from '@/components/Shell';
import { GroupHead } from '@/components/GroupHead';
import { PostCard } from '@/components/PostCard';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { access, ago, fmtWhen, getGroup, money, recentPosts } from '@/lib/hr';
import { createPost } from '@/lib/actions/content';
import { requestJoin } from '@/lib/actions/groups';

export const dynamic = 'force-dynamic';

export default async function GroupPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string; m?: string; e?: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  const { t = 'talk', m, e } = await searchParams;
  const g = await getGroup(id);
  if (!g) notFound();
  const a = await access(u, g);
  const d = await db();

  if (!a.member)
    return (
      <Shell>
        <GroupHead g={g} admin={false} member={false} />
        {a.requested ? (
          <div className="notice"><b>Request sent</b><span>A member of {g.name} will approve it. You’ll get a notification.</span></div>
        ) : (
          <form action={requestJoin}>
            <input type="hidden" name="groupId" value={g.id} />
            <p className="sub">{a.canJoin ? 'This circle is open to everyone in the group.' : 'This group is private. Ask to join and a member will approve you, or join right away if your name is in the yearbook.'}</p>
            <button className="pri">{a.canJoin ? 'Join' : 'Ask to join'}</button>
          </form>
        )}
      </Shell>
    );

  await d.update(schema.memberships).set({ lastSeenAt: new Date() }).where(and(eq(schema.memberships.groupId, g.id), eq(schema.memberships.userId, u.id)));

  let body: React.ReactNode;
  if (t === 'board') {
    const kids = await d.select({ id: schema.groups.id }).from(schema.groups).where(eq(schema.groups.parentId, g.id));
    const ids = [g.id, ...kids.map((k) => k.id)];
    const items = await d
      .select({ b: schema.boardItems, name: schema.users.name, gname: schema.groups.name })
      .from(schema.boardItems)
      .leftJoin(schema.users, eq(schema.users.id, schema.boardItems.userId))
      .innerJoin(schema.groups, eq(schema.groups.id, schema.boardItems.groupId))
      .where(inArray(schema.boardItems.groupId, ids))
      .orderBy(desc(schema.boardItems.createdAt))
      .limit(60);
    const mine = items;
    body = (
      <>
        <p className="sub" style={{ margin: '14px 0 4px' }}>Work, referrals and offers between classmates.{!g.parentId ? ' Posts from circles show here too.' : ''}</p>
        {mine.length ? (
          mine.map(({ b, name, gname }) => (
            <article className="card" key={b.id}>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 13, color: 'var(--mute)' }}>
                <span className="tag">{b.type}</span>
                {b.groupId !== g.id ? <span>From the {gname} circle</span> : null}
              </div>
              <h3>{b.title}</h3>
              <p>{b.body}</p>
              <small>{name || 'Former member'} • {ago(b.createdAt)}</small>
              {b.userId && b.userId !== u.id ? (
                <div className="more">
                  <Link className="lnk" href={`/ask/${b.userId}/ref?re=${encodeURIComponent(b.title)}`}>Reply privately</Link>
                  <Link className="lnk" href={`/u/${b.userId}`}>View profile</Link>
                </div>
              ) : null}
            </article>
          ))
        ) : (
          <div className="empty"><h3>Nothing posted yet</h3><p>Offer a service, ask for a referral, or share a job.</p></div>
        )}
        <Link className="pri" href={`/g/${g.id}/new?kind=board`}>Post to the board</Link>
      </>
    );
  } else if (t === 'events') {
    const evs = await d.select().from(schema.events).where(and(eq(schema.events.groupId, g.id), gte(schema.events.startsAt, new Date(Date.now() - 86_400_000)))).orderBy(asc(schema.events.startsAt));
    body = (
      <>
        <div style={{ marginTop: 6 }}>
          {evs.length ? (
            evs.map((ev) => (
              <Link key={ev.id} href={`/e/${ev.id}`} className="row">
                <b>{ev.title}</b>
                <span>{fmtWhen(ev.startsAt)}</span>
                {ev.priceCents ? <span className="red">{money(ev.priceCents)} tickets</span> : null}
              </Link>
            ))
          ) : (
            <div className="empty"><h3>No upcoming events</h3><p>Plan a meetup or reunion, or poll the group for a date first.</p></div>
          )}
        </div>
        <Link className="pri" href={`/g/${g.id}/new?kind=event`}>Plan an event</Link>
        <Link className="sec-btn" href={`/g/${g.id}/new?kind=poll`}>Poll for a date</Link>
      </>
    );
  } else if (t === 'photos') {
    const albums = await d.select().from(schema.albums).where(eq(schema.albums.groupId, g.id)).orderBy(asc(schema.albums.createdAt));
    const pics = await d
      .select({ id: schema.photos.id, albumId: schema.photos.albumId, pairId: schema.photos.pairId, side: schema.photos.pairSide })
      .from(schema.photos)
      .where(eq(schema.photos.groupId, g.id))
      .orderBy(desc(schema.photos.createdAt))
      .limit(300);
    body = (
      <>
        {albums.map((al) => {
          const ps = pics.filter((p) => p.albumId === al.id);
          return (
            <div key={al.id}>
              <div className="sec"><h3>{al.title}</h3><small style={{ color: 'var(--mute)' }}>{ps.length}</small></div>
              <div className="phgrid">
                {ps.slice(0, 30).map((p) => (
                  <Link key={p.id} href={`/photo/${p.id}`} aria-label={p.side ? `${p.side} photo` : 'Photo'}><img src={`/api/photo/${p.id}`} alt="" loading="lazy" /></Link>
                ))}
              </div>
            </div>
          );
        })}
        {!albums.length ? <div className="empty"><h3>No photos yet</h3><p>Add yearbook pages, old photos, or a then-and-now pair.</p></div> : null}
        <Link className="pri" href={`/g/${g.id}/new?kind=photos`}>Add photos</Link>
      </>
    );
  } else {
    const posts = await recentPosts(g.id);
    body = (
      <>
        <div>
          {posts.length ? (
            await Promise.all(posts.map((r) => <PostCard key={r.p.id} row={r} me={u.id} back={`/g/${g.id}`} />))
          ) : (
            <div className="empty"><h3>Start the conversation</h3><p>Share an old photo, ask a question, or tell classmates what you’re up to.</p></div>
          )}
        </div>
        <div className="comp">
          <form action={createPost}>
            <input type="hidden" name="groupId" value={g.id} />
            <input type="hidden" name="quick" value="1" />
            <label className="sr" htmlFor="ci">Write to {g.name}</label>
            <input id="ci" name="body" placeholder={`Write to ${g.name}…`} autoComplete="off" />
            <button>Send</button>
          </form>
          <div className="more">
            <Link className="lnk" href={`/g/${g.id}/new?kind=post`}>+ Photo or longer post</Link>
            <Link className="lnk" href={`/g/${g.id}/new?kind=event`}>+ Event</Link>
            <Link className="lnk" href={`/g/${g.id}/new?kind=poll`}>+ Poll</Link>
            <Link className="lnk" href={`/g/${g.id}/new?kind=life`}>+ Life event</Link>
          </div>
        </div>
      </>
    );
  }

  return (
    <Shell>
      <GroupHead g={g} admin={a.admin} member tab={t} me={u.id} />
      {m ? <div className="ok">{m}</div> : null}
      {e ? <div className="err">{e}</div> : null}
      {body}
    </Shell>
  );
}

