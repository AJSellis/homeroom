import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { and, eq } from 'drizzle-orm';
import { Shell, Back } from '@/components/Shell';
import { Submit } from '@/components/Submit';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { access, children, getGroup } from '@/lib/hr';
import { createCircle } from '@/lib/actions/groups';

export const dynamic = 'force-dynamic';
const TPL = ['Florida', 'Five Towns', 'Parents of little kids', 'Empty nesters', 'Golf', 'Running', 'Mahjong', 'Accountants', 'Lawyers', 'Real estate', 'Doctors'];

export default async function NewCircle({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ name?: string; yearbook?: string; e?: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const g = await getGroup(id);
  if (!g) notFound();
  if (!(await access(u, g)).member) redirect(`/g/${g.id}`);
  const yb = Boolean(sp.yearbook);
  const name = (sp.name || '').trim();
  const kids = await children(g.id);
  const words = name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3).map((w) => w.replace(/s$/, ''));
  const similar = words.length ? kids.find((k) => words.some((w) => k.name.toLowerCase().includes(w))) : null;
  const d = await db();
  const pool = await d
    .select({ id: schema.users.id, name: schema.users.name, job: schema.users.job })
    .from(schema.memberships)
    .innerJoin(schema.users, eq(schema.users.id, schema.memberships.userId))
    .where(and(eq(schema.memberships.groupId, g.id), eq(schema.memberships.status, 'active')));
  const sug = (j: string | null) => Boolean(words.length && j && words.some((w) => j.toLowerCase().includes(w)));
  const people = pool.filter((p) => p.id !== u.id).sort((a, b) => Number(sug(b.job)) - Number(sug(a.job)));
  return (
    <Shell>
      <Back href={`/g/${g.id}`}>{g.name}</Back>
      <h1 className="t1">{yb ? 'Add a club or team' : 'Start a circle'}</h1>
      <p className="sub">{yb ? 'A group from the yearbook: the band, a team, a club, a teacher’s class.' : `A smaller group inside ${g.name}. It gets its own conversation, board, events and photos.`}</p>
      {!yb ? (
        <div className="circles">
          {TPL.map((t) => (
            <Link key={t} href={`?name=${encodeURIComponent(t)}`}>{t}</Link>
          ))}
        </div>
      ) : null}
      <form method="get" style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        {yb ? <input type="hidden" name="yearbook" value="1" /> : null}
        <label className="sr" htmlFor="n">Name</label>
        <input className="field" id="n" name="name" defaultValue={name} placeholder={yb ? 'e.g. Varsity soccer' : 'e.g. Doctors, Golf, Five Towns'} />
        <button className="tg" style={{ minHeight: 52 }}>Check</button>
      </form>
      {similar ? (
        <div className="notice">
          <b>“{similar.name}” already exists here</b>
          <span>{similar.count} members. Joining keeps everyone in one place.</span>
          <Link className="lnk" href={`/g/${similar.id}`}>Open {similar.name} instead</Link>
        </div>
      ) : null}
      <form action={createCircle}>
        <input type="hidden" name="parentId" value={g.id} />
        <input type="hidden" name="name" value={name} />
        {yb ? <input type="hidden" name="yearbook" value="on" /> : null}
        {name ? (
          <>
            <div className="fl">Name: {name}</div>
            {yb ? (
              <>
                <label className="fl" htmlFor="page">Yearbook page <span className="opt">(optional)</span></label>
                <input className="field" id="page" name="page" inputMode="numeric" />
              </>
            ) : null}
            <label className="fl" htmlFor="about">Description <span className="opt">(optional)</span></label>
            <input className="field" id="about" name="about" placeholder="Who it’s for and what you’ll do" />
            <div className="fl">Who can join?</div>
            <div className="seg">
              <label><input type="radio" name="open" value="1" defaultChecked />Anyone in {g.name}</label>
              <label><input type="radio" name="open" value="0" />Members approve requests</label>
            </div>
            {people.length ? (
              <>
                <div className="sec"><h3>Invite from {g.name}</h3></div>
                {people.slice(0, 80).map((p) => (
                  <div className="pick" key={p.id}>
                    <input type="checkbox" name="invite" value={p.id} id={`i-${p.id}`} />
                    <label htmlFor={`i-${p.id}`}><b>{p.name}</b><small>{sug(p.job) ? <span className="tag">Suggested • </span> : null}{p.job || 'Member'}</small></label>
                  </div>
                ))}
              </>
            ) : null}
            {sp.e ? <div className="err">{sp.e}</div> : null}
            <Submit>{yb ? 'Add it' : 'Create circle'}</Submit>
            <p className="foot">Circles show to everyone in {g.name} once they have 3 members. Their conversations are for circle members only.</p>
          </>
        ) : null}
      </form>
    </Shell>
  );
}
