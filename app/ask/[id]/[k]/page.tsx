import { notFound } from 'next/navigation';
import Link from 'next/link';
import { and, eq } from 'drizzle-orm';
import { Shell, Back } from '@/components/Shell';
import { Submit } from '@/components/Submit';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { datingAllowed, first, sharesGroup } from '@/lib/hr';
import { ASKS } from '@/lib/asks';
import { crush, sendAsk } from '@/lib/actions/people';

export const dynamic = 'force-dynamic';

export default async function AskPage({ params, searchParams }: { params: Promise<{ id: string; k: string }>; searchParams: Promise<{ e?: string; re?: string }> }) {
  const u = await requireUser();
  const { id, k } = await params;
  const sp = await searchParams;
  const a = ASKS.find((x) => x.k === k);
  if (!a || !/^[0-9a-f-]{36}$/.test(id) || id === u.id || !(await sharesGroup(u.id, id))) notFound();
  const d = await db();
  const [m] = await d.select().from(schema.users).where(eq(schema.users.id, id));
  if (!m) notFound();
  const f = first(m.name);
  if (a.dating) {
    const allowed = await datingAllowed(u.id, id);
    const [sent] = await d.select().from(schema.crushes).where(and(eq(schema.crushes.fromId, u.id), eq(schema.crushes.toId, id)));
    const [back] = await d.select().from(schema.crushes).where(and(eq(schema.crushes.fromId, id), eq(schema.crushes.toId, u.id)));
    return (
      <Shell>
        <Back href={`/u/${id}`}>{m.name}</Back>
        <div className="eyebrow">Secret crush</div>
        {!allowed ? (
          <><h1 className="t1">Not available here</h1><p className="sub">Your school has turned off dating in its official class groups.</p></>
        ) : !u.dating || !m.dating ? (
          <>
            <h1 className="t1">Turn on dating first</h1>
            <p className="sub">Secret crushes work only between classmates who are single and turned on dating in their profile. {u.dating ? `${f} hasn’t, so this stays off.` : 'Turn it on and you’ll see who else has.'}</p>
            {!u.dating ? <Link className="pri" href="/profile#privacy">Turn on dating in my profile</Link> : null}
          </>
        ) : sent ? (
          <>
            <h1 className="t1">{back ? 'It’s mutual' : 'Kept secret'}</h1>
            <p className="sub">{back ? `${f} felt the same way. You’re the only two who know. Say hello in your Inbox.` : `${f} won’t know unless they tap your name too. Then you both find out at the same moment.`}</p>
            {back ? <Link className="pri" href="/inbox">Open Inbox</Link> : (
              <form action={crush}><input type="hidden" name="to" value={id} /><input type="hidden" name="undo" value="1" /><button className="lnk plain">Take it back</button></form>
            )}
          </>
        ) : (
          <>
            <h1 className="t1">Did you have a thing for {f}?</h1>
            <p className="sub">Nothing happens unless {f} does the same for you. If it’s mutual, you both find out. If not, no one ever knows.</p>
            <form action={crush}><input type="hidden" name="to" value={id} /><button className="pri">I had a crush on {f}</button></form>
          </>
        )}
        <p className="foot">Only classmates who are 18 or older and turned on dating can use this. Turn dating off and your crushes disappear.</p>
      </Shell>
    );
  }
  return (
    <Shell>
      <Back href={`/u/${id}`}>{m.name}</Back>
      <div className="eyebrow">To {m.name}</div>
      <h1 className="t1">{a.title}</h1>
      <p className="sub">{a.line}</p>
      <form action={sendAsk}>
        <input type="hidden" name="to" value={id} />
        <input type="hidden" name="kind" value={k} />
        {a.detail ? (
          <>
            <label className="fl" htmlFor="detail">{a.detail}</label>
            <input className="field" id="detail" name="detail" defaultValue={sp.re ? `Re: ${sp.re}` : ''} placeholder={a.detailPh} />
          </>
        ) : null}
        <label className="fl" htmlFor="body">Your message</label>
        <textarea className="field" id="body" name="body" defaultValue={a.ph} />
        {sp.e ? <div className="err">{sp.e}</div> : null}
        <Submit>Send to {f}</Submit>
      </form>
    </Shell>
  );
}
