import { notFound, redirect } from 'next/navigation';
import { Shell, Back } from '@/components/Shell';
import { Submit } from '@/components/Submit';
import { requireUser } from '@/lib/auth/session';
import { facultyAt, getPlace } from '@/lib/hr';
import { createCourse } from '@/lib/actions/faculty';

export const dynamic = 'force-dynamic';

export default async function NewCourse({ searchParams }: { searchParams: Promise<{ place?: string; e?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const p = sp.place && /^[0-9a-f-]{36}$/.test(sp.place) ? await getPlace(sp.place) : null;
  if (!p) notFound();
  const f = await facultyAt(u.id, p.id);
  if (!f?.verifiedAt) redirect(`/faculty/${p.id}`);
  return (
    <Shell>
      <Back href={`/faculty/${p.id}`}>Teachers of {p.short}</Back>
      <div className="eyebrow">New course</div>
      <h1 className="t1">Teach again</h1>
      <p className="sub">A course is its own group: live video sessions, a forum by topic, events and chat. Open to alumni of {p.short}, or by approval.</p>
      <form action={createCourse}>
        <input type="hidden" name="placeId" value={p.id} />
        <label className="fl" htmlFor="cn">Course name</label>
        <input className="field" id="cn" name="name" placeholder="e.g. The 1960s, Revisited" />
        <label className="fl" htmlFor="ca">What it’s about</label>
        <textarea className="field" id="ca" name="about" placeholder="What you’ll cover, who it’s for, what to bring" />
        <label className="fl" htmlFor="cw">When it meets <span className="opt">(optional)</span></label>
        <input className="field" id="cw" name="when" placeholder="e.g. Tuesdays 8pm, 6 weeks from Jan 13" />
        <div className="fl">Who can join</div>
        <div className="seg">
          <label><input type="radio" name="open" value="link" defaultChecked />Any {p.short} alum</label>
          <label><input type="radio" name="open" value="admin" />I approve each person</label>
        </div>
        {sp.e ? <div className="err">{sp.e}</div> : null}
        <Submit>Create course</Submit>
      </form>
    </Shell>
  );
}
