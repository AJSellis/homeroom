import { notFound, redirect } from 'next/navigation';
import { and, eq, isNull } from 'drizzle-orm';
import { Shell, Back } from '@/components/Shell';
import { Submit } from '@/components/Submit';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { access, getGroup } from '@/lib/hr';
import { decideRequest, leaveGroup, memberAction, resolveReport, setHour, setJoinRule } from '@/lib/actions/groups';

export const dynamic = 'force-dynamic';

export default async function Admin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ e?: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  const { e } = await searchParams;
  const g = await getGroup(id);
  if (!g) notFound();
  if (!(await access(u, g)).admin) redirect(`/g/${g.id}`);
  const d = await db();
  const rows = await d
    .select({ m: schema.memberships, u: schema.users })
    .from(schema.memberships)
    .innerJoin(schema.users, eq(schema.users.id, schema.memberships.userId))
    .where(eq(schema.memberships.groupId, g.id))
    .orderBy(schema.users.name);
  const roster = await d.select().from(schema.rosterNames).where(eq(schema.rosterNames.groupId, g.id));
  const reqs = rows.filter((r) => r.m.status === 'requested');
  const reports = await d
    .select({ r: schema.reports, p: schema.posts })
    .from(schema.reports)
    .innerJoin(schema.posts, eq(schema.posts.id, schema.reports.postId))
    .where(and(eq(schema.posts.groupId, g.id), isNull(schema.reports.resolvedAt), isNull(schema.posts.removedAt)));
  const hid = <input type="hidden" name="groupId" value={g.id} />;
  return (
    <Shell>
      <Back href={`/g/${g.id}`}>{g.name}</Back>
      <h1 className="t1">Group admin</h1>
      {e ? <div className="err">{e}</div> : null}
      <div className="sec"><h3>Who can join</h3></div>
      <form action={setJoinRule}>
        {hid}
        <div className="seg" style={{ marginTop: 10 }}>
          {[['match', 'Yearbook match or one vouch'], ['admin', 'Admin approves everyone'], ['link', 'Anyone with the link']].map(([k, l]) => (
            <label key={k}><input type="radio" name="rule" value={k} defaultChecked={g.joinRule === k} />{l}</label>
          ))}
        </div>
        <Submit className="sec-btn">Save</Submit>
      </form>
      <div className="sec"><h3>Join requests ({reqs.length})</h3></div>
      {reqs.length ? (
        reqs.map(({ u: x }) => {
          const yb = roster.some((r) => r.name.toLowerCase() === x.name.toLowerCase() || (x.thenName && r.name.toLowerCase() === x.thenName.toLowerCase()));
          return (
            <div className="card" key={x.id}>
              <b>{x.name}</b>
              {x.thenName ? <small>Then: {x.thenName}</small> : null}
              <p style={{ fontSize: 14, marginTop: 6 }}>{yb ? '✓ Name found in the yearbook list' : '• Not found in the yearbook list so far'}</p>
              <div className="more">
                <form action={decideRequest}>{hid}<input type="hidden" name="userId" value={x.id} /><input type="hidden" name="yes" value="1" /><button className="lnk">Approve</button></form>
                <form action={decideRequest}>{hid}<input type="hidden" name="userId" value={x.id} /><button className="lnk plain">Decline</button></form>
              </div>
            </div>
          );
        })
      ) : (
        <p className="sub" style={{ margin: '10px 0 0' }}>No requests waiting.</p>
      )}
      <div className="sec"><h3>Reported posts ({reports.length})</h3></div>
      {reports.length ? (
        reports.map(({ r, p }) => (
          <div className="card" key={r.id}>
            <small style={{ marginTop: 0 }}>{r.reason}</small>
            <p style={{ margin: '4px 0' }}>“{p.body.slice(0, 280)}”</p>
            <div className="more">
              <form action={resolveReport}>{hid}<input type="hidden" name="postId" value={p.id} /><button className="lnk plain">Keep it</button></form>
              <form action={resolveReport}>{hid}<input type="hidden" name="postId" value={p.id} /><input type="hidden" name="remove" value="1" /><button className="lnk">Remove post</button></form>
            </div>
          </div>
        ))
      ) : (
        <p className="sub" style={{ margin: '10px 0 0' }}>Nothing reported.</p>
      )}
      <div className="sec"><h3>Members</h3></div>
      {rows
        .filter((r) => r.m.status === 'active')
        .map(({ u: x, m }) => (
          <div className="kv" key={x.id}>
            <span>{x.name}{x.id === u.id ? ' (you)' : ''}<small>{m.role === 'admin' ? 'Admin' : 'Member'}</small></span>
            {x.id !== u.id ? (
              <div style={{ display: 'flex', gap: 6 }}>
                {m.role !== 'admin' ? (
                  <form action={memberAction}>{hid}<input type="hidden" name="userId" value={x.id} /><input type="hidden" name="what" value="admin" /><button className="tg">Make admin</button></form>
                ) : null}
                <form action={memberAction}>{hid}<input type="hidden" name="userId" value={x.id} /><input type="hidden" name="what" value="remove" /><button className="tg">Remove</button></form>
              </div>
            ) : (
              <form action={memberAction}>{hid}<input type="hidden" name="userId" value={x.id} /><input type="hidden" name="what" value="stepdown" /><button className="tg">Step down</button></form>
            )}
          </div>
        ))}
      <div className="sec"><h3>Homeroom hour</h3></div>
      <form action={setHour}>
        {hid}
        <label className="fl" htmlFor="when">Weekly drop-in time</label>
        <input className="field" id="when" name="when" defaultValue={g.hourWhen ?? ''} placeholder="e.g. Thursdays at 8:30 PM" />
        <Submit className="sec-btn">Save</Submit>
      </form>
      <form action={leaveGroup} className="foot">{hid}<button className="lnk plain">Leave this group</button></form>
    </Shell>
  );
}
