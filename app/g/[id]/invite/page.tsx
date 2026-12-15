import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { asc, eq } from 'drizzle-orm';
import { Shell, Back } from '@/components/Shell';
import { Submit } from '@/components/Submit';
import { Copy } from '@/components/Copy';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { access, getGroup } from '@/lib/hr';
import { appUrl } from '@/lib/env';
import { sendInvites, setContact } from '@/lib/actions/groups';

export const dynamic = 'force-dynamic';

export default async function Invite({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ e?: string; m?: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const g = await getGroup(id);
  if (!g) notFound();
  const a = await access(u, g);
  if (!a.member) redirect(`/g/${g.id}`);
  const d = await db();
  const all = await d.select().from(schema.rosterNames).where(eq(schema.rosterNames.groupId, g.id)).orderBy(asc(schema.rosterNames.name));
  const members = new Set((await d.select({ id: schema.memberships.userId }).from(schema.memberships).where(eq(schema.memberships.groupId, g.id))).map((r) => r.id));
  const notYet = all.filter((r) => !r.optedOut && !(r.userId && members.has(r.userId)));
  const onHR = notYet.filter((r) => r.userId);
  const withContact = notYet.filter((r) => !r.userId && r.contact);
  const none = notYet.filter((r) => !r.userId && !r.contact);
  const defaultNote = `Hi! I started a private Homeroom group for ${g.name}. Come catch up, share an old photo, and see what everyone’s doing now.`;
  const pick = (r: (typeof all)[number], label: string) => (
    <div className="pick" key={r.id}>
      <input type="checkbox" form="send" name="pick" value={r.id} id={`p-${r.id}`} defaultChecked={!r.invitedAt} />
      <label htmlFor={`p-${r.id}`}>
        <b>{r.name}</b>
        <small>{r.thenName ? `Then: ${r.thenName} • ` : ''}{r.invitedAt ? 'Invited already • ' : ''}{label}</small>
      </label>
    </div>
  );
  return (
    <Shell>
      <Back href={`/g/${g.id}`}>{g.name}</Back>
      <h1 className="t1">Invite to {g.name}</h1>
      <p className="sub">Every invitation comes from you. Homeroom never scrapes or messages anyone on its own.</p>
      {sp.m ? <div className="ok">{sp.m}</div> : null}
      {sp.e ? <div className="err">{sp.e}</div> : null}
      <div className="stat">
        <div><b>{notYet.length}</b><span>Not here yet</span></div>
        <div><b>{onHR.length}</b><span>On Homeroom</span></div>
        <div><b>{none.length}</b><span>Need contact</span></div>
      </div>
      <Link className="sec-btn" href={`/g/${g.id}/roster`}>Add names from the yearbook</Link>
      {onHR.length ? <><div className="sec"><h3>Already on Homeroom</h3></div>{onHR.map((r) => pick(r, 'Gets an invitation in the app'))}</> : null}
      {withContact.length ? <><div className="sec"><h3>With contact</h3></div>{withContact.map((r) => pick(r, `Invitation to ${r.contact}`))}</> : null}
      {none.length ? (
        <>
          <div className="sec"><h3>No contact yet</h3></div>
          <p style={{ color: 'var(--mute)', fontSize: 14 }}>Add an email if you have one, or reach them with your private link below.</p>
          {none.slice(0, 60).map((r) => (
            <form action={setContact} className="kv" key={r.id}>
              <input type="hidden" name="groupId" value={g.id} />
              <input type="hidden" name="rosterId" value={r.id} />
              <span style={{ flex: 1 }}>{r.name}{r.thenName ? <small>Then: {r.thenName}</small> : null}</span>
              <input className="field" name="contact" placeholder="Email" aria-label={`Email for ${r.name}`} style={{ maxWidth: 170, minHeight: 40 }} />
              <button className="tg">Add</button>
            </form>
          ))}
        </>
      ) : null}
      <form action={sendInvites} id="send">
        <input type="hidden" name="groupId" value={g.id} />
        <div className="sec"><h3>Who sends the invitations?</h3></div>
        <div className="seg" style={{ marginTop: 10 }}>
          <label><input type="radio" name="sentBy" value="me" defaultChecked />I’ll send them</label>
          <label><input type="radio" name="sentBy" value="us" />Homeroom sends for me</label>
        </div>
        <p style={{ color: 'var(--mute)', fontSize: 14, margin: '8px 0 0' }}>Either way the invitation is in your name, with your note. Up to 100 a day; every email has an unsubscribe link.</p>
        <label className="chk"><input type="checkbox" name="helpFind" defaultChecked /> Ask members to help find classmates with no contact</label>
        <label className="fl" htmlFor="note">Your note</label>
        <textarea className="field" id="note" name="note" defaultValue={defaultNote} style={{ minHeight: 110 }} />
        {notYet.length ? <Submit pending="Sending…">Send invitations</Submit> : null}
      </form>
      <div className="fl">Or share your private link</div>
      <Copy text={`${appUrl()}/i/${g.inviteToken}`} />
      <p style={{ color: 'var(--mute)', fontSize: 13 }}>People who join by link follow the group’s join rule: yearbook match or a vouch from a member.</p>
    </Shell>
  );
}
