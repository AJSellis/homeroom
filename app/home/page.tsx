import Link from 'next/link';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { Shell } from '@/components/Shell';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { ago, memberCount, myGroups } from '@/lib/hr';
import { signOut } from '@/app/(auth)/actions';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const u = await requireUser();
  const d = await db();
  const notes = await d
    .select()
    .from(schema.notifications)
    .where(and(eq(schema.notifications.userId, u.id), isNull(schema.notifications.readAt)))
    .orderBy(desc(schema.notifications.createdAt))
    .limit(5);
  const groups = (await myGroups(u.id)).filter((r) => !r.g.parentId);
  const counts = await Promise.all(groups.map((r) => memberCount(r.g.id)));
  return (
    <Shell>
      <h1 className="t1">Your overview</h1>
      <div className="sec">
        <h3>New since your last visit</h3>
        <Link href="/notifications" className="lnk" style={{ padding: '6px 0' }}>All notifications</Link>
      </div>
      {notes.length ? (
        notes.map((n) => (
          <Link key={n.id} href={n.href} className="row">
            <b>{n.text}</b>
            <span>{ago(n.createdAt)}</span>
          </Link>
        ))
      ) : (
        <p className="sub" style={{ margin: '10px 0 0' }}>You’re all caught up.</p>
      )}
      <Link href="/chances" className="row" style={{ border: '1px solid var(--ink)', borderRadius: 12, padding: '14px 16px', marginTop: 14 }}>
        <b>Unfinished business</b>
        <span>Everything you never did in high school: the intro, the deal, the thank-you, the crush</span>
      </Link>
      <div className="h3">Your groups</div>
      {groups.length ? (
        groups.map((r, i) => (
          <Link key={r.g.id} href={`/g/${r.g.id}`} className="row">
            <b>{r.g.name}</b>
            <span>
              {r.place ? `${r.place.city}, ${r.place.state} • ` : ''}
              {counts[i]} member{counts[i] === 1 ? '' : 's'}
            </span>
          </Link>
        ))
      ) : (
        <div className="empty">
          <h3>Find your people</h3>
          <p>Search for your school, camp or team. If your class isn’t here yet, start it.</p>
        </div>
      )}
      <Link href="/start" className="pri">Find or start a group</Link>
      <div className="h3">Explore</div>
      <Link href="/search" className="row"><b>Search</b><span>Classmates, posts and boards across your groups</span></Link>
      <Link href="/profile" className="row"><b>{u.name}</b><span>Your profile</span></Link>
      <Link href="/settings" className="row"><b>Settings</b><span>Notifications, privacy, your account</span></Link>
      <form action={signOut} className="foot"><button className="lnk plain">Sign out</button></form>
    </Shell>
  );
}
