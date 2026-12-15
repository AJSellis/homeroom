import Link from 'next/link';
import { Shell } from '@/components/Shell';
import { requireUser } from '@/lib/auth/session';
import { memberCount, myGroups } from '@/lib/hr';

export const dynamic = 'force-dynamic';

export default async function Groups() {
  const u = await requireUser();
  const rows = await myGroups(u.id);
  const top = rows.filter((r) => !r.g.parentId);
  const kids = (id: string) => rows.filter((r) => r.g.parentId === id);
  const counts = new Map(await Promise.all(rows.map(async (r) => [r.g.id, await memberCount(r.g.id)] as const)));
  const item = (r: (typeof rows)[number], depth: number): React.ReactNode => (
    <div key={r.g.id}>
      <Link href={`/g/${r.g.id}`} className="row" style={{ paddingLeft: depth * 18 }}>
        <b>{depth ? '↳ ' : ''}{r.g.name}</b>
        <span>
          {r.g.kind === 'yearbook' ? 'From the yearbook • ' : depth ? 'Circle • ' : r.place ? `${r.place.city}, ${r.place.state} • ` : ''}
          {counts.get(r.g.id)} members
        </span>
      </Link>
      {kids(r.g.id).map((k) => item(k, depth + 1))}
    </div>
  );
  return (
    <Shell>
      <h1 className="t1">My groups</h1>
      <div style={{ marginTop: 14 }}>{top.map((r) => item(r, 0))}</div>
      {rows.filter((r) => r.g.parentId && !rows.some((p) => p.g.id === r.g.parentId)).map((r) => item(r, 0))}
      <Link href="/start" className="lnk" style={{ marginTop: 12 }}>Find or start a group</Link>
    </Shell>
  );
}
