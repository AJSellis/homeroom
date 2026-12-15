import { desc, eq } from 'drizzle-orm';
import { Shell, Back } from '@/components/Shell';
import { requireUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { ago } from '@/lib/hr';
import { markAllRead, openNotification } from '@/lib/actions/content';

export const dynamic = 'force-dynamic';

export default async function Notifications() {
  const u = await requireUser();
  const d = await db();
  const list = await d.select().from(schema.notifications).where(eq(schema.notifications.userId, u.id)).orderBy(desc(schema.notifications.createdAt)).limit(100);
  return (
    <Shell>
      <Back href="/home">Your overview</Back>
      <div className="gh"><h1 className="t1">Notifications</h1><a className="lnk" href="/settings" style={{ paddingTop: 8 }}>Settings</a></div>
      {list.length ? (
        list.map((n) => (
          <form action={openNotification} key={n.id}>
            <input type="hidden" name="id" value={n.id} />
            <button className="row">
              <b>{n.readAt ? '' : '● '}{n.text}</b>
              <span>{ago(n.createdAt)}</span>
            </button>
          </form>
        ))
      ) : (
        <p className="sub">Nothing yet.</p>
      )}
      {list.some((n) => !n.readAt) ? <form action={markAllRead}><button className="lnk">Mark all as read</button></form> : null}
    </Shell>
  );
}
