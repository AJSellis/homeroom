import Link from 'next/link';
import { desc, eq, inArray } from 'drizzle-orm';
import { Shell, Av } from '@/components/Shell';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { ago } from '@/lib/hr';

export const dynamic = 'force-dynamic';

export default async function Inbox({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const u = await requireUser();
  const { e } = await searchParams;
  const d = await db();
  const mine = await d.select().from(schema.convMembers).where(eq(schema.convMembers.userId, u.id));
  const ids = mine.map((m) => m.conversationId);
  const convs = ids.length ? await d.select().from(schema.conversations).where(inArray(schema.conversations.id, ids)).orderBy(desc(schema.conversations.lastAt)) : [];
  const rows = await Promise.all(
    convs.map(async (c) => {
      const [last] = await d.select({ m: schema.messages, name: schema.users.name }).from(schema.messages).leftJoin(schema.users, eq(schema.users.id, schema.messages.userId)).where(eq(schema.messages.conversationId, c.id)).orderBy(desc(schema.messages.createdAt)).limit(1);
      const members = await d.select({ id: schema.users.id, name: schema.users.name, photoId: schema.users.photoId }).from(schema.convMembers).innerJoin(schema.users, eq(schema.users.id, schema.convMembers.userId)).where(eq(schema.convMembers.conversationId, c.id));
      const other = members.find((m) => m.id !== u.id);
      const read = mine.find((m) => m.conversationId === c.id)?.lastReadAt;
      const unread = last && last.m.userId !== u.id && (!read || last.m.createdAt > read);
      const quiet = Date.now() - c.lastAt.getTime() > 30 * 86_400_000 && c.kind === 'group';
      return { c, last, other, n: members.length, unread, quiet };
    })
  );
  const row = (r: (typeof rows)[number]) => (
    <Link key={r.c.id} href={`/c/${r.c.id}`} className="row" style={{ display: 'grid', gridTemplateColumns: '40px minmax(0,1fr) auto', gap: 12, alignItems: 'center' }}>
      {r.c.kind === 'dm' ? <Av name={r.other?.name} photoId={r.other?.photoId} /> : <div className="av" style={{ background: 'var(--ink)', color: '#fff', fontSize: 13 }}>{r.n}</div>}
      <div>
        <b>{r.c.kind === 'dm' ? r.other?.name || 'Former member' : r.c.title}</b>
        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {r.last ? <>{r.last.m.label ? <i style={{ fontStyle: 'normal', color: 'var(--red)', fontWeight: 600 }}>{r.last.m.label} </i> : null}{r.last.m.userId === u.id ? 'You: ' : ''}{r.last.m.body}</> : r.c.origin}
        </span>
      </div>
      {r.unread ? <span className="badge">New</span> : <small style={{ color: 'var(--mute)' }}>{r.last ? ago(r.last.m.createdAt) : ''}</small>}
    </Link>
  );
  const active = rows.filter((r) => !r.quiet);
  const quiet = rows.filter((r) => r.quiet);
  return (
    <Shell>
      <h1 className="t1">Inbox</h1>
      <p className="sub">Private messages, group chats, referrals and asks.</p>
      {e ? <div className="err">{e}</div> : null}
      {active.length ? active.map(row) : <div className="empty"><h3>No messages yet</h3><p>Message a classmate from their profile, or start a chat from a photo, thread or event.</p></div>}
      {quiet.length ? (
        <details style={{ marginTop: 14 }}>
          <summary className="lnk plain">Archived ({quiet.length})</summary>
          {quiet.map(row)}
          <small style={{ color: 'var(--mute)' }}>Group chats archive after 30 quiet days. Send a message to bring one back.</small>
        </details>
      ) : null}
    </Shell>
  );
}
