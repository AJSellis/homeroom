import { notFound } from 'next/navigation';
import { devMailbox } from '@/lib/email';
import { showDevCodes } from '@/lib/env';

export const dynamic = 'force-dynamic';

export default function DevMail() {
  if (!showDevCodes()) notFound();
  const mail = devMailbox();
  return (
    <main className="app" style={{ maxWidth: 680, margin: '0 auto', padding: '28px 22px' }}>
      <h1 className="t1">Test mailbox</h1>
      <p className="sub">Demo mode only. Emails Homeroom would have sent.</p>
      {mail.length ? mail.map((m, i) => (
        <div className="card" key={i}>
          <b>{m.subject}</b>
          <small>To {m.to} • {new Date(m.at).toLocaleString('en-US', { timeZone: 'America/New_York' })}</small>
          <pre style={{ whiteSpace: 'pre-wrap', font: 'inherit', margin: '8px 0 0' }}>{m.text}</pre>
        </div>
      )) : <p>No emails yet.</p>}
    </main>
  );
}
