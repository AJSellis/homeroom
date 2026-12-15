import Link from 'next/link';
import { getUser } from '@/lib/auth/session';
import { unreadCount } from '@/lib/hr';

export async function Shell({ children, bare }: { children: React.ReactNode; bare?: boolean }) {
  const u = bare ? null : await getUser();
  const unread = u ? await unreadCount(u.id) : 0;
  return (
    <div className="app">
      <header className="top">
        <Link href={u ? '/home' : '/'} className="word">Homeroom</Link>
        {u && u.profileDoneAt ? (
          <nav className="hr">
            <Link href="/search">Search</Link>
            <Link href="/inbox">Inbox{unread ? <span className="badge">{unread}</span> : null}</Link>
            <Link href="/groups">My groups</Link>
          </nav>
        ) : null}
      </header>
      <main>{children}</main>
    </div>
  );
}

export function Av({ name, photoId }: { name?: string | null; photoId?: string | null }) {
  return (
    <div className="av" aria-hidden="true">
      {photoId ? <img src={`/api/photo/${photoId}`} alt="" /> : (name || '?').trim()[0]?.toUpperCase()}
    </div>
  );
}

export function Back({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="lnk back">{children}</Link>;
}
