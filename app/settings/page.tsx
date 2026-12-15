import Link from 'next/link';
import { Shell, Back } from '@/components/Shell';
import { Submit } from '@/components/Submit';
import { requireUser } from '@/lib/auth/session';
import { myGroups } from '@/lib/hr';
import { deleteAccount, saveSettings } from '@/lib/actions/people';
import { signOut } from '@/app/(auth)/actions';

export const dynamic = 'force-dynamic';

export default async function Settings({ searchParams }: { searchParams: Promise<{ e?: string; m?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const gs = await myGroups(u.id);
  return (
    <Shell>
      <Back href="/home">Your overview</Back>
      <h1 className="t1">Settings</h1>
      {sp.m ? <div className="ok">{sp.m}</div> : null}
      <form action={saveSettings}>
        <div className="sec"><h3>Email digest</h3></div>
        <div className="seg" style={{ marginTop: 10 }}>
          {[['off', 'Off'], ['daily', 'Daily'], ['weekly', 'Weekly']].map(([k, l]) => (
            <label key={k}><input type="radio" name="digest" value={k} defaultChecked={u.digest === k} />{l}</label>
          ))}
        </div>
        <p style={{ color: 'var(--mute)', fontSize: 14, margin: '8px 0 0' }}>Messages and asks sent to you are emailed right away. Group activity comes in the digest.</p>
        <div className="sec"><h3>Each group</h3></div>
        {gs.map(({ g, m }) => (
          <div key={g.id} style={{ padding: '12px 0', borderBottom: '1px solid var(--line)' }}>
            <b style={{ display: 'block', marginBottom: 8 }}>{g.parentId ? '↳ ' : ''}{g.name}</b>
            <div className="seg">
              {[['all', 'Everything'], ['replies', 'Replies and mentions'], ['muted', 'Muted']].map(([k, l]) => (
                <label key={k} style={{ minHeight: 38, padding: '6px 10px', fontSize: 14 }}><input type="radio" name={`level:${g.id}`} value={k} defaultChecked={m.level === k} />{l}</label>
              ))}
            </div>
          </div>
        ))}
        <Submit>Save settings</Submit>
      </form>
      <div className="sec"><h3>Your account</h3></div>
      <a className="row" href="/settings/export"><b>Download your data</b><span>Your profile, groups, posts and messages as a file</span></a>
      <Link className="row" href="/privacy"><b>Privacy</b><span>What we collect and who sees it</span></Link>
      <Link className="row" href="/terms"><b>Terms</b></Link>
      <form action={signOut}><button className="lnk">Sign out</button></form>
      <details style={{ marginTop: 18 }}>
        <summary className="lnk plain">Delete your account</summary>
        <form action={deleteAccount} className="card">
          <p>Your profile, posts and messages are removed. Groups you started stay with their members. This can’t be undone.</p>
          <label className="fl" htmlFor="confirm">Type DELETE to confirm</label>
          <input className="field" id="confirm" name="confirm" autoComplete="off" />
          {sp.e ? <div className="err">{sp.e}</div> : null}
          <Submit>Delete my account</Submit>
        </form>
      </details>
    </Shell>
  );
}
