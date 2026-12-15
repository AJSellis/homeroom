import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Shell } from '@/components/Shell';
import { CodeFlow } from '@/components/CodeFlow';
import { getUser } from '@/lib/auth/session';

export default async function Signin() {
  const u = await getUser();
  if (u?.profileDoneAt) redirect('/home');
  return (
    <Shell bare>
      <div className="eyebrow">Who’s in your homeroom?</div>
      <h1 className="t1">Sign in</h1>
      <p className="sub">Enter your email to get a sign-in code. New here? The same code creates your account.</p>
      <CodeFlow purpose="signin" cta="Send sign-in code" />
      <p className="foot" style={{ paddingTop: 18 }}>
        By continuing you agree to the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy policy</Link>.
      </p>
      <p className="tagline">Everyone’s still in your homeroom.</p>
    </Shell>
  );
}
