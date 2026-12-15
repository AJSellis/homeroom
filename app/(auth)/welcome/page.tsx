import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Shell } from '@/components/Shell';
import { Submit } from '@/components/Submit';
import { getUser } from '@/lib/auth/session';
import { saveWelcome } from '../actions';

export default async function Welcome({ searchParams }: { searchParams: Promise<{ next?: string; e?: string }> }) {
  const u = await getUser();
  if (!u) redirect('/signin');
  const { next = '/home', e } = await searchParams;
  return (
    <Shell bare>
      <div className="eyebrow">Welcome to Homeroom</div>
      <h1 className="t1">Tell classmates who you are</h1>
      <p className="sub">A name they’ll recognize and what you do now. You can change this anytime.</p>
      <form action={saveWelcome}>
        <input type="hidden" name="next" value={next} />
        <label className="fl" htmlFor="name">Full name</label>
        <input className="field" id="name" name="name" autoComplete="name" defaultValue={u.name} placeholder="First and last name" />
        <label className="fl" htmlFor="then">Name back then <span className="opt">(optional)</span></label>
        <input className="field" id="then" name="then" defaultValue={u.thenName ?? ''} placeholder="Maiden name or nickname classmates knew" />
        <label className="fl" htmlFor="year">Class year <span className="opt">(optional)</span></label>
        <input className="field" id="year" name="year" inputMode="numeric" maxLength={4} defaultValue={u.classYear ?? ''} placeholder="e.g. 1998" />
        <label className="fl" htmlFor="job">What you do now <span className="opt">(optional)</span></label>
        <input className="field" id="job" name="job" defaultValue={u.job ?? ''} placeholder="e.g. Real estate attorney" />
        <label className="fl" htmlFor="city">City <span className="opt">(optional)</span></label>
        <input className="field" id="city" name="city" defaultValue={u.city ?? ''} placeholder="Where you live now" />
        <label className="chk" style={{ marginTop: 22 }}>
          <input type="checkbox" name="adult" /> <span>I’m 18 or older and agree to the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy policy</Link></span>
        </label>
        {e ? <div className="err">{e}</div> : null}
        <Submit>Save and continue</Submit>
      </form>
    </Shell>
  );
}
