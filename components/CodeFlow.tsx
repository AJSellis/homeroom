'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { finishCode, startCode } from '@/app/(auth)/actions';

export function CodeFlow({ purpose, token, cta, emailLabel = 'Email address' }: { purpose: 'signin' | 'invite'; token?: string; cta: string; emailLabel?: string }) {
  const r = useRouter();
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [dev, setDev] = useState<string | undefined>();
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    setErr('');
    setBusy(true);
    const res = await startCode(email, purpose, token);
    setBusy(false);
    if (!res.ok) return setErr(res.error || 'Try again.');
    setDev(res.devCode);
    setStep('code');
    setTimeout(() => boxes.current[0]?.focus(), 50);
  }
  async function verify(e?: React.FormEvent) {
    e?.preventDefault();
    const code = boxes.current.map((b) => b?.value || '').join('');
    if (code.length < 6) return setErr('Enter all six digits.');
    setBusy(true);
    const res = await finishCode(email, code, purpose);
    setBusy(false);
    if (!res.ok) {
      setErr(res.error || 'Try again.');
      boxes.current.forEach((b) => b && (b.value = ''));
      boxes.current[0]?.focus();
      return;
    }
    r.push(res.next!);
    r.refresh();
  }

  if (step === 'email')
    return (
      <form onSubmit={send} noValidate>
        <label className="sr" htmlFor="email">{emailLabel}</label>
        <input className="field" id="email" type="email" autoComplete="email" placeholder={emailLabel} value={email} onChange={(e) => setEmail(e.target.value)} />
        {err ? <div className="err">{err}</div> : null}
        <button className="pri" disabled={busy}>{busy ? 'Sending code…' : cta}</button>
      </form>
    );
  return (
    <form onSubmit={verify} noValidate>
      <h1 className="t1">Check your email</h1>
      <p className="sub">Enter the six-digit code we sent to {email}.</p>
      <div className="code">
        {Array.from({ length: 6 }, (_, i) => (
          <input
            key={i}
            ref={(el) => { boxes.current[i] = el; }}
            inputMode="numeric"
            maxLength={1}
            aria-label={`Digit ${i + 1}`}
            autoComplete={i ? 'off' : 'one-time-code'}
            onChange={(e) => {
              e.target.value = e.target.value.replace(/\D/g, '').slice(-1);
              if (e.target.value && i < 5) boxes.current[i + 1]?.focus();
              if (boxes.current.every((b) => b?.value)) verify();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Backspace' && !(e.target as HTMLInputElement).value && i) boxes.current[i - 1]?.focus();
            }}
            onPaste={(e) => {
              const d = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
              if (!d) return;
              e.preventDefault();
              d.split('').forEach((c, j) => boxes.current[j] && (boxes.current[j]!.value = c));
              if (d.length === 6) verify();
            }}
          />
        ))}
      </div>
      {dev ? <div className="devcode">Test mode: your code is <b>{dev}</b></div> : null}
      {err ? <div className="err">{err}</div> : null}
      <button className="pri" disabled={busy}>{busy ? 'Checking…' : purpose === 'invite' ? 'Verify and join' : 'Verify and sign in'}</button>
      <button type="button" className="lnk" onClick={() => send()}>Resend code</button>
    </form>
  );
}
