import Link from 'next/link';
import { and, eq, ilike, isNull, ne, or, sql } from 'drizzle-orm';
import { Shell, Back } from '@/components/Shell';
import { Submit } from '@/components/Submit';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { getPlace, memberCount, membership, PLACE_KIND_LIST } from '@/lib/hr';
import { addPlace, requestJoin, startGroup } from '@/lib/actions/groups';

export const dynamic = 'force-dynamic';

type SP = { q?: string; place?: string; add?: string; year?: string; e?: string };

export default async function Start({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const d = await db();
  const place = await getPlace(sp.place);

  if (sp.add)
    return (
      <Shell>
        <Back href="/start">Search</Back>
        <h1 className="t1">Add a place</h1>
        <p className="sub">Include the town, so classmates find the right one. Two schools can share a name.</p>
        <form action={addPlace}>
          <label className="fl" htmlFor="name">Name</label>
          <input className="field" id="name" name="name" defaultValue={sp.q} placeholder="Full name, e.g. Lincoln High School" />
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 90px', gap: 10 }}>
            <div>
              <label className="fl" htmlFor="city">Town or city</label>
              <input className="field" id="city" name="city" placeholder="e.g. Great Neck" />
            </div>
            <div>
              <label className="fl" htmlFor="state">State</label>
              <input className="field" id="state" name="state" maxLength={2} placeholder="NY" style={{ textTransform: 'uppercase' }} />
            </div>
          </div>
          <div className="fl">What kind of place?</div>
          <div className="seg">
            {PLACE_KIND_LIST.map((k, i) => (
              <label key={k}><input type="radio" name="kind" value={k} defaultChecked={!i} />{k}</label>
            ))}
          </div>
          {sp.e ? <div className="err">{sp.e}</div> : null}
          <Submit>Continue</Submit>
        </form>
      </Shell>
    );

  if (place) {
    const tops = await d.select().from(schema.groups).where(and(eq(schema.groups.placeId, place.id), isNull(schema.groups.parentId), ne(schema.groups.kind, 'course'))).orderBy(schema.groups.classYear);
    const rows = await Promise.all(tops.map(async (g) => ({ g, n: await memberCount(g.id), m: await membership(u.id, g.id) })));
    const year = Number(sp.year) || null;
    const hit = year ? rows.find((r) => r.g.classYear === year) : null;
    const joinBtn = (r: (typeof rows)[number]) =>
      r.m?.status === 'active' ? (
        <Link className="tg on" href={`/g/${r.g.id}`}>Open</Link>
      ) : r.m ? (
        <span className="tg">Requested</span>
      ) : (
        <form action={requestJoin}>
          <input type="hidden" name="groupId" value={r.g.id} />
          <button className="tg">Request to join</button>
        </form>
      );
    return (
      <Shell>
        <Back href="/start">Search</Back>
        <h1 className="t1">Start a group</h1>
        <div className="notice" style={{ borderLeftColor: 'var(--red)' }}>
          <b>{place.name}</b>
          <span>{place.city}, {place.state} • {place.kind}</span>
        </div>
        {rows.length ? (
          <>
            <div className="sec"><h3>Already on Homeroom</h3></div>
            <p style={{ color: 'var(--mute)', fontSize: 14 }}>Join yours instead of starting a new one.</p>
            {rows.map((r) => (
              <div className="kv" key={r.g.id}>
                <span>{r.g.name}<small>{r.n} members</small></span>
                {joinBtn(r)}
              </div>
            ))}
          </>
        ) : (
          <div className="notice"><b>No one has started a group here yet</b><span>Yours will be the first. Classmates who search for {place.short} will find it.</span></div>
        )}
        {hit ? (
          <div className="notice"><b>{hit.g.name} is already on Homeroom</b><span>{hit.n} members. Join them, and invite anyone missing from inside the group.</span></div>
        ) : (
          <form action={startGroup}>
            <input type="hidden" name="placeId" value={place.id} />
            <label className="fl" htmlFor="year">{place.kind === 'School' ? 'Your class year' : 'Your years there (optional)'}</label>
            <input className="field" id="year" name="year" inputMode="numeric" maxLength={9} defaultValue={sp.year} placeholder={place.kind === 'School' ? 'e.g. 1998' : 'e.g. 1994–1998'} />
            {sp.e ? <div className="err">{sp.e}</div> : null}
            <Submit>{place.kind === 'School' ? 'Find or start my class' : 'Start the group'}</Submit>
          </form>
        )}
        <div className="sec"><h3>More at {place.short}</h3></div>
        <Link className="row" href={`/faculty/${place.id}`}><b>Teachers and courses</b><span>Find the teachers you remember, or join a course they run</span></Link>
        <Link className="row" href={`/school/${place.id}`}><b>Work at {place.short}?</b><span>Claim the school page</span></Link>
        <p className="foot">Groups are private. Only people you invite, or members approve, can see what’s inside.</p>
      </Shell>
    );
  }

  const q = (sp.q || '').trim();
  const results =
    q.length >= 2
      ? await d
          .select({ p: schema.places, n: sql<number>`(select count(*)::int from groups g where g.place_id = ${schema.places.id} and g.parent_id is null)` })
          .from(schema.places)
          .where(or(ilike(schema.places.name, `%${q}%`), ilike(schema.places.short, `%${q}%`), ilike(schema.places.city, `%${q}%`)))
          .limit(25)
      : [];
  return (
    <Shell>
      <h1 className="t1">Find your people</h1>
      <p className="sub">Search for your school, camp, team or company. If your class is already here, you’ll join them instead of starting over.</p>
      <form>
        <label className="sr" htmlFor="q">Search by name or town</label>
        <input className="field" id="q" name="q" defaultValue={q} placeholder="Search by name or town" autoComplete="off" />
        <button className="pri">Search</button>
      </form>
      {q.length >= 2 ? (
        results.length ? (
          results.map(({ p, n }) => (
            <Link key={p.id} href={`/start?place=${p.id}`} className="row">
              <b>{p.name}</b>
              <span>{p.city}, {p.state} • {p.kind}</span>
              <span className={n ? 'red' : ''} style={{ display: 'block' }}>{n ? `On Homeroom • ${n} group${n > 1 ? 's' : ''}` : 'Not on Homeroom yet'}</span>
            </Link>
          ))
        ) : (
          <p className="sub">No matches for “{q}”.</p>
        )
      ) : null}
      <Link href={`/start?add=1${q ? `&q=${encodeURIComponent(q)}` : ''}`} className="lnk" style={{ marginTop: 10 }}>Can’t find it? Add it</Link>
    </Shell>
  );
}
