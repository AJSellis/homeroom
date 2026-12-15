import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { and, eq } from 'drizzle-orm';
import { Shell, Back } from '@/components/Shell';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { access, getGroup, yy } from '@/lib/hr';
import { vouch } from '@/lib/actions/groups';

export const dynamic = 'force-dynamic';

const VER: Record<string, string> = { yearbook: 'Name in the yearbook', invited: 'Invited by a classmate', vouched: 'Vouched for', admin: 'Approved by an admin', founder: 'Started the group' };

export default async function Members({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  const { q = '' } = await searchParams;
  const g = await getGroup(id);
  if (!g) notFound();
  if (!(await access(u, g)).member) redirect(`/g/${g.id}`);
  const d = await db();
  const rows = await d
    .select({ m: schema.memberships, u: schema.users })
    .from(schema.memberships)
    .innerJoin(schema.users, eq(schema.users.id, schema.memberships.userId))
    .where(eq(schema.memberships.groupId, g.id))
    .orderBy(schema.users.name);
  const t = q.toLowerCase();
  const hit = (x: (typeof rows)[number]['u']) => !t || `${x.name} ${x.job || ''} ${x.city || ''} ${x.thenName || ''}`.toLowerCase().includes(t);
  const active = rows.filter((r) => r.m.status === 'active' && hit(r.u));
  const waiting = rows.filter((r) => r.m.status === 'requested');
  return (
    <Shell>
      <Back href={`/g/${g.id}`}>{g.name}</Back>
      <h1 className="t1">{g.name} members</h1>
      <form style={{ marginTop: 16 }}>
        <label className="sr" htmlFor="q">Search this group</label>
        <input className="field" id="q" name="q" defaultValue={q} placeholder="Search by name, job or city" />
      </form>
      {active.map(({ u: x, m }) => (
        <Link key={x.id} href={`/u/${x.id}`} className="row">
          <b>{x.name}{x.id === u.id ? ' (you)' : ''}</b>
          <span>
            {x.classYear ? `Class of ${yy(x.classYear)} • ` : ''}
            {x.job || 'Member'}
            {m.verified ? ` • ✓ ${VER[m.verified] || 'Verified'}` : ''}
          </span>
        </Link>
      ))}
      {waiting.length ? (
        <>
          <div className="sec"><h3>Waiting to join ({waiting.length})</h3></div>
          <p style={{ color: 'var(--mute)', fontSize: 14 }}>Know them? Vouch and they’re in.</p>
          {waiting.map(({ u: x }) => (
            <div className="kv" key={x.id}>
              <span>{x.name}{x.thenName ? <small>Then: {x.thenName}</small> : null}</span>
              <form action={vouch}>
                <input type="hidden" name="groupId" value={g.id} />
                <input type="hidden" name="userId" value={x.id} />
                <button className="tg">I know them</button>
              </form>
            </div>
          ))}
        </>
      ) : null}
    </Shell>
  );
}
