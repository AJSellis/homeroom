import { notFound, redirect } from 'next/navigation';
import { Shell, Back } from '@/components/Shell';
import { Submit } from '@/components/Submit';
import { requireUser } from '@/lib/auth/session';
import { access, getGroup, getPlace } from '@/lib/hr';
import { hasAnthropicKey } from '@/lib/env';
import { addRoster } from '@/lib/actions/groups';

export const dynamic = 'force-dynamic';

export default async function Roster({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string; e?: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const g = await getGroup(id);
  if (!g) notFound();
  if (!(await access(u, g)).member) redirect(`/g/${g.id}`);
  const place = await getPlace(g.placeId);
  return (
    <Shell>
      <Back href={`/g/${g.id}`}>{g.name}</Back>
      {sp.new ? <div className="eyebrow">Your group is ready</div> : null}
      <h1 className="t1">Add your yearbook</h1>
      <p className="sub">For {g.name}{place ? ` • ${place.city}, ${place.state}` : ''}. We read the names, then check who’s already on Homeroom.</p>
      <form action={addRoster}>
        <input type="hidden" name="groupId" value={g.id} />
        <div className="card">
          <b>Photograph the pages</b>
          <p style={{ color: 'var(--mute)', fontSize: 14 }}>Shoot the senior portrait pages and the index, flat and in good light. 10 to 20 photos covers most classes.{hasAnthropicKey() ? '' : ' We’ll keep the pages; reading names from photos turns on soon, so type the names you remember below too.'}</p>
          <input className="field" style={{ paddingTop: 12, marginTop: 10 }} type="file" name="pages" accept="image/*" capture="environment" multiple aria-label="Yearbook pages" />
        </div>
        <div className="card">
          <b>Upload a class list</b>
          <p style={{ color: 'var(--mute)', fontSize: 14 }}>A CSV or text file from a reunion committee or the school, one name per line.</p>
          <input className="field" style={{ paddingTop: 12, marginTop: 10 }} type="file" name="list" accept=".csv,.txt,text/plain" aria-label="Class list" />
        </div>
        <label className="fl" htmlFor="names">Or type the names you remember</label>
        <textarea className="field" id="names" name="names" placeholder={'One full name per line\nAdd a maiden name in parentheses: Sarah Bloom (Katz)'} />
        {sp.e ? <div className="err">{sp.e}</div> : null}
        <Submit pending="Reading…">Find classmates</Submit>
      </form>
      <p className="foot">No yearbook handy? Start with the names you remember. Any member can add pages from their copy later.</p>
    </Shell>
  );
}
