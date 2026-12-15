import Link from 'next/link';
import { and, eq, inArray, ne } from 'drizzle-orm';
import { Shell, Av } from '@/components/Shell';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { myGroupIds } from '@/lib/hr';
import { ASKS } from '@/lib/asks';

export const dynamic = 'force-dynamic';

export default async function Chances() {
  const u = await requireUser();
  const d = await db();
  const gids = await myGroupIds(u.id);
  const mates = gids.length
    ? await d
        .selectDistinct({ id: schema.users.id, name: schema.users.name, photoId: schema.users.photoId, job: schema.users.job, openBiz: schema.users.openBiz, mentor: schema.users.mentor })
        .from(schema.memberships)
        .innerJoin(schema.users, eq(schema.users.id, schema.memberships.userId))
        .where(and(inArray(schema.memberships.groupId, gids), eq(schema.memberships.status, 'active'), ne(schema.users.id, u.id)))
        .limit(200)
    : [];
  const pick = <T,>(a: T[], n: number) => [...a].sort(() => Math.random() - 0.5).slice(0, n);
  const biz = mates.filter((m) => m.openBiz);
  const asks = ASKS.filter((a) => !a.dating || u.dating);
  return (
    <Shell>
      <div className="eyebrow">Unfinished business</div>
      <h1 className="t1">Everything you never did in high school</h1>
      <p className="sub">Ask for the intro, the referral, the coffee. Or finally say thanks.</p>
      <div className="asks">
        {asks.map((a) => (
          <a key={a.k} href={`#${a.k}`} className={a.dating ? 'crush' : ''}><b>{a.title}</b><span>{a.line}</span></a>
        ))}
      </div>
      {mates.length ? (
        <>
          {asks.map((a) => {
            const pool = a.k === 'deal' || a.k === 'ref' || a.k === 'collab' ? (biz.length ? biz : mates) : a.k === 'advice' ? mates.filter((m) => m.mentor).concat(mates) : mates;
            return (
              <section key={a.k} id={a.k}>
                <div className="sec"><h3>{a.title}</h3></div>
                {pick(Array.from(new Map(pool.map((m) => [m.id, m])).values()), 3).map((m) => (
                  <Link key={m.id} href={`/ask/${m.id}/${a.k}`} className="row" style={{ display: 'grid', gridTemplateColumns: '40px minmax(0,1fr)', gap: 12, alignItems: 'center' }}>
                    <Av name={m.name} photoId={m.photoId} />
                    <div><b>{m.name}</b><span>{m.job ? `${m.job} • ` : ''}{a.label}</span></div>
                  </Link>
                ))}
              </section>
            );
          })}
        </>
      ) : (
        <div className="empty"><h3>Join a group first</h3><p>Once you’re in a class group, this fills with people you can reach out to.</p><Link className="pri" href="/start">Find your school</Link></div>
      )}
    </Shell>
  );
}
