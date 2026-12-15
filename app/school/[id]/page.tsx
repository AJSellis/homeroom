import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { Shell, Back } from '@/components/Shell';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { getPlace, isPlaceAdmin, yy } from '@/lib/hr';
import { claimPlace, grantPlace, schoolSettings } from '@/lib/actions/groups';

export const dynamic = 'force-dynamic';

export default async function School({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string; e?: string; grant?: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const p = await getPlace(id);
  if (!p) notFound();
  const admin = await isPlaceAdmin(u.id, id);
  const d = await db();
  const gs = await d
    .select({ g: schema.groups, n: sql<number>`(select count(*)::int from memberships m where m.group_id = ${schema.groups.id} and m.status = 'active')` })
    .from(schema.groups)
    .where(and(eq(schema.groups.placeId, id), eq(schema.groups.kind, 'class')))
    .orderBy(schema.groups.classYear);
  const total = gs.reduce((s, x) => s + Number(x.n), 0);
  const [news] = await d
    .select({ n: sql<number>`count(distinct ${schema.users.id})::int` })
    .from(schema.users)
    .innerJoin(schema.memberships, eq(schema.memberships.userId, schema.users.id))
    .innerJoin(schema.groups, eq(schema.groups.id, schema.memberships.groupId))
    .where(and(eq(schema.groups.placeId, id), eq(schema.users.schoolNews, true), isNotNull(schema.users.profileDoneAt)));
  if (!admin) {
    return (
      <Shell>
        <Back href={`/start?place=${id}`}>{p.name}</Back>
        <div className="eyebrow">For schools</div>
        <h1 className="t1">Claim {p.name}</h1>
        <p className="sub">Staff can mark class groups as official, share news with alumni who opt in, and decide whether dating is available in official groups. Alumni keep running their own groups.</p>
        {sp.m ? <div className="ok">{sp.m}</div> : null}
        {u.isStaff && sp.grant ? (
          <form action={grantPlace} className="card">
            <input type="hidden" name="placeId" value={id} />
            <input type="hidden" name="userId" value={sp.grant} />
            <p>Confirm the work email matches the school before granting access.</p>
            <button className="pri">Grant school access</button>
          </form>
        ) : null}
        {p.claimedAt && !u.isStaff ? (
          <p>This school has already been claimed.</p>
        ) : (
          <form action={claimPlace}>
            <input type="hidden" name="placeId" value={id} />
            <label className="fl" htmlFor="role">Your role at the school</label>
            <input className="field" id="role" name="role" placeholder="e.g. Director of Alumni Relations" />
            <label className="fl" htmlFor="workEmail">Work email</label>
            <input className="field" id="workEmail" name="workEmail" type="email" placeholder="name@school.org" />
            <button className="pri">Request to claim</button>
            <p className="foot">We confirm every claim with the school before it goes live.</p>
          </form>
        )}
      </Shell>
    );
  }
  return (
    <Shell>
      <Back href="/home">Your overview</Back>
      <div className="eyebrow">School dashboard</div>
      <h1 className="t1">{p.name}</h1>
      <p className="sub">{p.city}, {p.state}</p>
      {sp.m ? <div className="ok">{sp.m}</div> : null}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10 }}>
        <div className="stat"><b>{total}</b><span>alumni on Homeroom</span></div>
        <div className="stat"><b>{gs.length}</b><span>class groups</span></div>
        <div className="stat"><b>{news?.n ?? 0}</b><span>want school news</span></div>
      </div>
      <p style={{ color: 'var(--mute)', fontSize: 14 }}>You see counts only. Alumni choose whether to hear from the school.</p>
      <form action={schoolSettings}>
        <input type="hidden" name="placeId" value={id} />
        <div className="sec"><h3>Dating</h3></div>
        <label className="chk"><input type="checkbox" name="noDating" defaultChecked={p.noDating} /> Turn off dating in official class groups</label>
        <div className="sec"><h3>Class groups</h3></div>
        {gs.map(({ g, n }) => (
          <label className="chk" key={g.id} style={{ justifyContent: 'space-between' }}>
            <span><input type="checkbox" name={`official:${g.id}`} defaultChecked={g.official} /> Official: <Link href={`/g/${g.id}`}>Class of {g.classYear ?? yy(null)}</Link></span>
            <small style={{ color: 'var(--mute)' }}>{n} members</small>
          </label>
        ))}
        <button className="pri">Save</button>
      </form>
    </Shell>
  );
}
