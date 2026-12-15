import { eq } from 'drizzle-orm';
import { Shell, Back, Av } from '@/components/Shell';
import { Submit } from '@/components/Submit';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { addFamily, saveProfile } from '@/lib/actions/people';

export const dynamic = 'force-dynamic';

export default async function Profile({ searchParams }: { searchParams: Promise<{ e?: string; m?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const d = await db();
  const fam = await d.select().from(schema.family).where(eq(schema.family.userId, u.id));
  const chk = (name: string, on: boolean, label: string, note?: string) => (
    <>
      <label className="chk"><input type="checkbox" name={name} defaultChecked={on} /> {label}</label>
      {note ? <small style={{ display: 'block', color: 'var(--mute)', fontSize: 13, margin: '-4px 0 0 30px' }}>{note}</small> : null}
    </>
  );
  return (
    <Shell>
      <Back href="/home">Your overview</Back>
      <h1 className="t1">Your profile</h1>
      <p className="sub">This is what members of your groups see.</p>
      {sp.m ? <div className="ok">{sp.m}</div> : null}
      <form action={saveProfile}>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <div style={{ transform: 'scale(1.5)', transformOrigin: 'left center', marginRight: 20 }}><Av name={u.name} photoId={u.photoId} /></div>
          <div>
            <label className="fl" htmlFor="photo" style={{ margin: 0 }}>{u.photoId ? 'Change photo' : 'Add a photo'}</label>
            <input type="file" id="photo" name="photo" accept="image/*" />
            {u.photoId ? <label className="chk" style={{ minHeight: 30, margin: 0 }}><input type="checkbox" name="removePhoto" /> Remove photo</label> : null}
          </div>
        </div>
        <label className="fl" htmlFor="name">Full name</label>
        <input className="field" id="name" name="name" defaultValue={u.name} />
        <label className="fl" htmlFor="then">Name back then <span className="opt">(optional)</span></label>
        <input className="field" id="then" name="then" defaultValue={u.thenName ?? ''} placeholder="Maiden name or nickname" />
        <label className="fl" htmlFor="year">Class year</label>
        <input className="field" id="year" name="year" inputMode="numeric" maxLength={4} defaultValue={u.classYear ?? ''} />
        <label className="fl" htmlFor="job">What you do now</label>
        <input className="field" id="job" name="job" defaultValue={u.job ?? ''} />
        <label className="fl" htmlFor="work">Where you work <span className="opt">(optional)</span></label>
        <input className="field" id="work" name="work" defaultValue={u.work ?? ''} />
        <label className="fl" htmlFor="city">City</label>
        <input className="field" id="city" name="city" defaultValue={u.city ?? ''} />
        <label className="fl" htmlFor="about">About <span className="opt">(optional)</span></label>
        <textarea className="field" id="about" name="about" defaultValue={u.about ?? ''} placeholder="Family, what you’ve been up to, what you’d love to hear about" style={{ minHeight: 100 }} />
        <div className="sec" id="privacy"><h3>Privacy</h3></div>
        {chk('showCity', u.showCity, 'Show my city to group members')}
        {chk('openBiz', u.openBiz, 'Open to referrals and business on boards')}
        {chk('schoolNews', u.schoolNews, 'Get news from my school')}
        {chk('wideSearch', u.wideSearch, 'Let alumni from other classes at my schools find me in search')}
        {chk('mentor', u.mentor, 'Open to mentoring students and recent grads')}
        {chk('dating', u.dating, 'I’m single and open to dating classmates', 'Only classmates who also turn this on can see it. Turning it off erases your crushes.')}
        {sp.e ? <div className="err">{sp.e}</div> : null}
        <Submit>Save profile</Submit>
      </form>
      <div className="sec"><h3>Family</h3></div>
      <p style={{ color: 'var(--mute)', fontSize: 14 }}>Link siblings, parents and kids who went to the same school. They confirm before it shows.</p>
      {fam.map((f) => (
        <div className="kv" key={f.id}><span>{f.name}<small>Your {f.relation.toLowerCase()}{f.classYear ? ` • Class of ${f.classYear}` : ''}</small></span><small>{f.confirmedAt ? 'Confirmed' : 'Waiting'}</small></div>
      ))}
      <form action={addFamily}>
        <div className="seg" style={{ marginTop: 10 }}>
          {['Sibling', 'Parent', 'Child', 'Spouse', 'Cousin'].map((r, i) => (
            <label key={r}><input type="radio" name="relation" value={r} defaultChecked={!i} />{r}</label>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 110px', gap: 10 }}>
          <div><label className="fl" htmlFor="fn">Name</label><input className="field" id="fn" name="name" /></div>
          <div><label className="fl" htmlFor="fy">Class year</label><input className="field" id="fy" name="year" inputMode="numeric" maxLength={4} /></div>
        </div>
        <Submit className="sec-btn">Add relative</Submit>
      </form>
    </Shell>
  );
}
