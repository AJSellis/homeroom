import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Shell } from '@/components/Shell';
import { getUser } from '@/lib/auth/session';

export default async function Landing() {
  const u = await getUser();
  if (u?.profileDoneAt) redirect('/home');
  return (
    <Shell bare>
      <h1 className="t1">Who’s in your homeroom?</h1>
      <p className="sub">Bring your class, camp or team back together.</p>
      <Link href="/signin" className="pri">Get started</Link>
      <p style={{ textAlign: 'center', margin: '16px 0 0' }}>
        Already a member? <Link href="/signin" className="lnk">Sign in</Link>
      </p>
      <div className="h3">How it works</div>
      <div className="row"><b>🏫 Find your school, camp or team</b></div>
      <div className="row"><b>📖 Join your class, or start it from the yearbook</b></div>
      <div className="row"><b>👋 Reconnect with your people</b></div>
    </Shell>
  );
}
