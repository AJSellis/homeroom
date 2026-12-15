import { notFound, redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { Shell, Back } from '@/components/Shell';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { access, first, fmtWhen, getGroup, money } from '@/lib/hr';
import { chatFrom, rsvp } from '@/lib/actions/content';

export const dynamic = 'force-dynamic';

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await db();
  const [e] = await d.select().from(schema.events).where(eq(schema.events.id, id));
  if (!e) notFound();
  const g = await getGroup(e.groupId);
  if (!g || !(await access(u, g)).member) redirect(`/g/${e.groupId}`);
  const rs = await d
    .select({ r: schema.rsvps, name: schema.users.name })
    .from(schema.rsvps)
    .innerJoin(schema.users, eq(schema.users.id, schema.rsvps.userId))
    .where(eq(schema.rsvps.eventId, id));
  const mine = rs.find((x) => x.r.userId === u.id)?.r.status;
  const going = rs.filter((x) => x.r.status === 'Going');
  const [host] = e.createdBy ? await d.select().from(schema.users).where(eq(schema.users.id, e.createdBy)) : [];
  const deadline = e.refundDays ? new Date(e.startsAt.getTime() - e.refundDays * 86_400_000) : null;
  return (
    <Shell>
      <Back href={`/g/${g.id}?t=events`}>{g.name} events</Back>
      <h1 className="t1" style={{ marginTop: 6 }}>{e.title}</h1>
      <h2 style={{ fontWeight: 600, fontSize: 18, margin: '16px 0 4px' }}>{fmtWhen(e.startsAt)}</h2>
      <div style={{ color: 'var(--mute)' }}>{e.location || 'Location to be announced.'}</div>
      {e.details ? <p style={{ margin: '18px 0 0', whiteSpace: 'pre-line' }}>{e.details}</p> : null}
      {e.priceCents ? (
        <div className="card">
          <b style={{ fontFamily: 'var(--serif)', fontSize: 28 }}>{money(e.priceCents)}</b> <span style={{ color: 'var(--mute)' }}>per ticket</span>
          {e.includes ? <p>{e.includes}</p> : null}
          <small>{e.capacity ? `${e.capacity} spots • ` : ''}{deadline ? `Full refund until ${deadline.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}` : 'No refunds'}</small>
          <small>Ticket checkout opens once the host connects payments. RSVP below to hold your spot.</small>
        </div>
      ) : null}
      <div className="fl">Your response</div>
      <div className="seg">
        {['Going', 'Maybe', 'Can’t go'].map((s) => (
          <form action={rsvp} key={s}>
            <input type="hidden" name="eventId" value={id} />
            <input type="hidden" name="status" value={s} />
            <button className="tg" style={mine === s ? { background: 'var(--red)', color: '#fff', borderColor: 'var(--red)' } : { color: 'var(--ink)' }}>{s}</button>
          </form>
        ))}
      </div>
      <p style={{ color: 'var(--mute)', fontSize: 14, marginTop: 14 }}>
        {going.length} going{going.length ? `: ${going.slice(0, 6).map((x) => (x.r.userId === u.id ? 'you' : first(x.name))).join(', ')}${going.length > 6 ? ' and more' : ''}` : ''}
      </p>
      <p style={{ color: 'var(--mute)', fontSize: 14, margin: 0 }}>Hosted by {host ? (host.id === u.id ? 'you' : host.name) : 'a member'}</p>
      {mine === 'Going' && going.length > 1 ? (
        <>
          <div className="sec"><h3>Side chats</h3></div>
          <div className="more">
            {['Everyone going', 'Carpool', 'Our table'].map((l) => (
              <form action={chatFrom} key={l}>
                <input type="hidden" name="kind" value="event" />
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="label" value={l} />
                <button className="lnk">{l}</button>
              </form>
            ))}
          </div>
        </>
      ) : null}
    </Shell>
  );
}

