import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, eq, sql } from 'drizzle-orm';
import { Shell, Back, Av } from '@/components/Shell';
import { Submit } from '@/components/Submit';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { belongsToPlace, getPlace, isPlaceAdmin } from '@/lib/hr';
import { claimFaculty, confirmFaculty } from '@/lib/actions/faculty';

export const dynamic = 'force-dynamic';

export default async function Faculty({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string; e?: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const p = await getPlace(id);
  if (!p) notFound();
  const d = await db();
  const list = await d
    .select({ f: schema.faculty, name: schema.users.name, photoId: schema.users.photoId })
    .from(schema.faculty)
    .innerJoin(schema.users, eq(schema.users.id, schema.faculty.userId))
    .where(eq(schema.faculty.placeId, id))
    .orderBy(schema.users.name);
  const courses = await d
    .select({ g: schema.groups, n: sql<number>`(select count(*)::int from memberships m where m.group_id = ${schema.groups.id} and m.status = 'active')`, teacher: schema.users.name })
    .from(schema.groups)
    .leftJoin(schema.users, eq(schema.users.id, schema.groups.createdBy))
    .where(and(eq(schema.groups.placeId, id), eq(schema.groups.kind, 'course')));
  const mine = list.find((x) => x.f.userId === u.id)?.f;
  const canConfirm = (await isPlaceAdmin(u.id, id)) || (await belongsToPlace(u.id, id));
  return (
    <Shell>
      <Back href={`/start?place=${id}`}>{p.name}</Back>
      <div className="eyebrow">Faculty</div>
      <h1 className="t1">Teachers of {p.short}</h1>
      <p className="sub">The teachers, coaches and counselors you remember. They can run courses here: live sessions, a forum and office hours.</p>
      {sp.m ? <div className="ok">{sp.m}</div> : null}
      {sp.e ? <div className="err">{sp.e}</div> : null}
      {list.length ? (
        list.map(({ f, name, photoId }) => (
          <div key={f.id} className="row" style={{ display: 'grid', gridTemplateColumns: '40px minmax(0,1fr) auto', gap: 12, alignItems: 'center' }}>
            <Av name={name} photoId={photoId} />
            <div>
              {f.userId === u.id ? <b>{name} (you)</b> : <Link href={`/u/${f.userId}`}><b>{name}</b></Link>}
              <span>{f.title}{f.years ? ` • ${f.years}` : ''}</span>
            </div>
            {f.verifiedAt ? (
              <small style={{ color: 'var(--mute)' }}>Confirmed</small>
            ) : canConfirm && f.userId !== u.id ? (
              <form action={confirmFaculty}><input type="hidden" name="id" value={f.id} /><button className="tg">They taught here</button></form>
            ) : (
              <small style={{ color: 'var(--mute)' }}>Waiting</small>
            )}
          </div>
        ))
      ) : (
        <div className="empty"><h3>No teachers yet</h3><p>Invite a favorite teacher from your class group. They’ll show up here.</p></div>
      )}
      <div className="sec"><h3>Courses</h3></div>
      {courses.length ? (
        courses.map(({ g, n, teacher }) => (
          <Link key={g.id} href={`/g/${g.id}`} className="topic">
            <div><b>{g.name}</b><span>{teacher}{g.hourWhen ? ` • ${g.hourWhen}` : ''}</span></div>
            <em>{n} enrolled</em>
          </Link>
        ))
      ) : (
        <p style={{ color: 'var(--mute)' }}>No courses yet.</p>
      )}
      {mine?.verifiedAt ? <Link className="pri" href={`/course/new?place=${id}`}>Start a course</Link> : null}
      <details style={{ marginTop: 22 }} open={!list.length && !mine}>
        <summary className="lnk plain">{mine ? 'Edit your faculty listing' : 'Did you teach or work here?'}</summary>
        <form action={claimFaculty} className="card">
          <input type="hidden" name="placeId" value={id} />
          <label className="fl" htmlFor="ft" style={{ marginTop: 0 }}>What you taught or did</label>
          <input className="field" id="ft" name="title" defaultValue={mine?.title} placeholder="e.g. AP History teacher, varsity coach" />
          <label className="fl" htmlFor="fy">Years <span className="opt">(optional)</span></label>
          <input className="field" id="fy" name="years" defaultValue={mine?.years ?? ''} placeholder="e.g. 1988–2015" />
          <Submit>{mine ? 'Save' : 'List me as faculty'}</Submit>
          <p className="foot" style={{ marginTop: 10 }}>The school, or any alum who remembers you, confirms you before you can run a course.</p>
        </form>
      </details>
    </Shell>
  );
}
