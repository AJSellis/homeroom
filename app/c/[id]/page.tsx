import { notFound } from 'next/navigation';
import { and, asc, eq } from 'drizzle-orm';
import { Shell, Back } from '@/components/Shell';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { ago, first } from '@/lib/hr';
import { leaveChat, sendMessage } from '@/lib/actions/people';
import { startCall } from '@/lib/actions/faculty';

export const dynamic = 'force-dynamic';

export default async function Conversation({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await db();
  const [me] = await d.select().from(schema.convMembers).where(and(eq(schema.convMembers.conversationId, id), eq(schema.convMembers.userId, u.id)));
  if (!me) notFound();
  const [c] = await d.select().from(schema.conversations).where(eq(schema.conversations.id, id));
  const people = await d.select({ id: schema.users.id, name: schema.users.name, job: schema.users.job }).from(schema.convMembers).innerJoin(schema.users, eq(schema.users.id, schema.convMembers.userId)).where(eq(schema.convMembers.conversationId, id));
  const msgs = await d.select().from(schema.messages).where(eq(schema.messages.conversationId, id)).orderBy(asc(schema.messages.createdAt)).limit(300);
  await d.update(schema.convMembers).set({ lastReadAt: new Date() }).where(and(eq(schema.convMembers.conversationId, id), eq(schema.convMembers.userId, u.id)));
  const other = people.find((p) => p.id !== u.id);
  const nameOf = (uid: string | null) => first(people.find((p) => p.id === uid)?.name || 'Former member');
  return (
    <Shell>
      <Back href="/inbox">Inbox</Back>
      <div className="gh">
        <div>
          <h1 className="t1" style={{ fontSize: 30 }}>{c.kind === 'dm' ? other?.name || 'Former member' : c.title}</h1>
          <small>{c.kind === 'dm' ? other?.job || '' : `You, ${people.filter((p) => p.id !== u.id).map((p) => first(p.name)).join(', ')}`}</small>
        </div>
        <div className="gl" style={{ paddingTop: 8 }}>
          <form action={startCall}><input type="hidden" name="conversationId" value={id} /><button className="lnk">Video call</button></form>
          {c.kind === 'dm' && other ? <a className="lnk" href={`/u/${other.id}`}>Profile</a> : null}
        </div>
      </div>
      {c.origin ? <small style={{ color: 'var(--mute)' }}>{c.origin}</small> : null}
      <div className="bub">
        {msgs.length ? (
          msgs.map((m) => (
            <div key={m.id} className={m.userId === u.id ? 'me' : ''}>
              {m.label ? <em>{m.label}</em> : c.kind === 'group' && m.userId !== u.id ? <em>{nameOf(m.userId)}</em> : null}
              <p>{m.body}</p>
              <time>{ago(m.createdAt)}</time>
            </div>
          ))
        ) : (
          <p className="sub" style={{ margin: 0 }}>Say hello to get it started.</p>
        )}
      </div>
      {c.kind === 'group' ? (
        <form action={leaveChat}><input type="hidden" name="conversationId" value={id} /><button className="lnk plain" style={{ fontSize: 14 }}>Leave chat</button></form>
      ) : null}
      <div className="comp">
        <form action={sendMessage}>
          <input type="hidden" name="conversationId" value={id} />
          <label className="sr" htmlFor="mi">Message</label>
          <input id="mi" name="body" placeholder="Message…" autoComplete="off" autoFocus />
          <button>Send</button>
        </form>
      </div>
    </Shell>
  );
}
