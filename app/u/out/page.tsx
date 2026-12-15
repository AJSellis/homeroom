import Link from 'next/link';
import { db, schema } from '@/lib/db';
import { verifyOptOut } from '@/lib/optout';

export const dynamic = 'force-dynamic';

export default async function OptOut({ searchParams }: { searchParams: Promise<{ c?: string; s?: string; done?: string }> }) {
  const { c, s, done } = await searchParams;
  const contact = c && s && verifyOptOut(c, s) ? c.toLowerCase() : null;
  async function confirm() {
    'use server';
    if (!contact) return;
    const d = await db();
    await d.insert(schema.optOuts).values({ contact }).onConflictDoNothing();
    const { redirect } = await import('next/navigation');
    redirect('/u/out?done=1');
  }
  return (
    <main className="app" style={{ maxWidth: 520, margin: '0 auto', padding: '40px 22px' }}>
      <Link className="word" href="/">Homeroom</Link>
      {done ? (
        <><h1 className="t1" style={{ marginTop: 24 }}>You won’t hear from us again</h1><p className="sub">No one on Homeroom can send an invitation to that address.</p></>
      ) : contact ? (
        <>
          <h1 className="t1" style={{ marginTop: 24 }}>Stop all invitations?</h1>
          <p className="sub">{contact} will never get another Homeroom invitation or reminder from anyone.</p>
          <form action={confirm}><button className="pri">Stop invitations</button></form>
        </>
      ) : (
        <><h1 className="t1" style={{ marginTop: 24 }}>Link not valid</h1><p className="sub">Use the link from the bottom of the invitation email.</p></>
      )}
    </main>
  );
}
