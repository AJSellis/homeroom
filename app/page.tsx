import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Shell } from '@/components/Shell';
import { getUser } from '@/lib/auth/session';

export default async function Landing() {
  const u = await getUser();
  if (u?.profileDoneAt) redirect('/home');
  return (
    <Shell bare>
      <div className="eyebrow">Who’s in your homeroom?</div>
      <h1 className="t1">Everyone’s still in your homeroom.</h1>
      <p className="sub">Rebuild your class, camp or team from the yearbook. Find the people you lost touch with, plan the reunion, and do business with people you’ve known forever.</p>
      <Link href="/signin" className="pri">Get started</Link>
      <Link href="/signin" className="sec-btn">Sign in</Link>
      <div className="h3">How it works</div>
      <div className="row"><b>Find your school, camp or team</b><span>Every place shows its town, so you join the right one.</span></div>
      <div className="row"><b>Add the yearbook</b><span>Photograph the pages or paste the names. We find who’s already here.</span></div>
      <div className="row"><b>Invite your class</b><span>Every invitation comes from a classmate. We never scrape or buy lists.</span></div>
      <p className="foot">
        <Link href="/terms">Terms</Link> · <Link href="/privacy">Privacy</Link>
      </p>
    </Shell>
  );
}
