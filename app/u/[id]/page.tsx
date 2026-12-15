import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { Shell, Back, Av } from '@/components/Shell';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { datingAllowed, first, sharesGroup, yy } from '@/lib/hr';
import { ASKS } from '@/lib/asks';
import { messageUser } from '@/lib/actions/people';

export const dynamic = 'force-dynamic';

export default async function Person({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  if (id === u.id) redirect('/profile');
  if (!(await sharesGroup(u.id, id))) notFound();
  const d = await db();
  const [m] = await d.select().from(schema.users).where(eq(schema.users.id, id));
  if (!m) notFound();
  const showCrush = u.dating && m.dating && (await datingAllowed(u.id, id));
  const asks = ASKS.filter((a) => !a.dating || showCrush);
  return (
    <Shell>
      <Back href="/groups">My groups</Back>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginTop: 6 }}>
        <div style={{ transform: 'scale(1.6)', transformOrigin: 'left center', marginRight: 24 }}><Av name={m.name} photoId={m.photoId} /></div>
        <h1 className="t1">{m.name}</h1>
      </div>
      <p className="sub" style={{ marginBottom: 0 }}>{m.classYear ? `Class of ${yy(m.classYear)}` : ''}{m.thenName ? ` • Then: ${m.thenName}` : ''}</p>
      <div style={{ display: 'grid', gridTemplateColumns: '110px minmax(0,1fr)', gap: '10px 12px', marginTop: 18 }}>
        {m.job ? <><span style={{ color: 'var(--mute)', fontSize: 14 }}>Now</span><span>{m.job}{m.work ? `, ${m.work}` : ''}</span></> : null}
        {m.city && m.showCity ? <><span style={{ color: 'var(--mute)', fontSize: 14 }}>Lives in</span><span>{m.city}</span></> : null}
        {m.about ? <><span style={{ color: 'var(--mute)', fontSize: 14 }}>About</span><span style={{ whiteSpace: 'pre-line' }}>{m.about}</span></> : null}
      </div>
      <form action={messageUser}>
        <input type="hidden" name="to" value={m.id} />
        <button className="pri" style={{ marginTop: 26 }}>Send {first(m.name)} a message</button>
      </form>
      <div className="sec" style={{ marginTop: 26 }}><h3>What do you want to do?</h3></div>
      <div className="asks">
        {asks.map((a) => (
          <Link key={a.k} href={`/ask/${m.id}/${a.k}`} className={a.dating ? 'crush' : ''}><b>{a.title}</b><span>{a.line}</span></Link>
        ))}
      </div>
    </Shell>
  );
}
