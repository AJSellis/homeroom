import Link from 'next/link';
import { Back } from '@/components/Shell';
import { children, getGroup, getPlace, memberCount, type Group } from '@/lib/hr';

export async function GroupHead({ g, admin, member, tab, me }: { g: Group; admin: boolean; member: boolean; tab?: string; me?: string }) {
  const [place, parent, n, kids] = await Promise.all([getPlace(g.placeId), g.parentId ? getGroup(g.parentId) : null, memberCount(g.id), children(g.id)]);
  const circles = kids.filter((k) => k.kind !== 'yearbook' && (k.count >= 3 || k.createdBy === me));
  const yearbook = kids.filter((k) => k.kind === 'yearbook');
  const sub =
    g.kind === 'course'
      ? `Course${place ? ` • ${place.short}` : ''}${g.hourWhen ? ` • ${g.hourWhen}` : ''}`
      : g.kind === 'yearbook'
      ? `From the yearbook${g.yearbookPage ? `, page ${g.yearbookPage}` : ''}`
      : g.parentId
        ? `Circle in ${parent?.name ?? 'a group'}`
        : g.official && place
          ? `Official ${place.short} group`
          : place
            ? `${place.city}, ${place.state}`
            : 'Private group';
  return (
    <>
      {parent ? <Back href={`/g/${parent.id}`}>{parent.name}</Back> : null}
      <div className="gh">
        <div>
          <h1 className="t1">{g.name}</h1>
          <small>{sub} • {n} member{n === 1 ? '' : 's'}</small>
        </div>
        {member ? (
          <div className="gl">
            {!g.parentId ? <Link className="lnk" href={`/g/${g.id}/invite`}>Invite</Link> : null}
            <Link className="lnk" href={`/g/${g.id}/members`}>Members</Link>
            {admin ? <Link className="lnk" href={`/g/${g.id}/admin`}>Admin</Link> : null}
            {place && !g.parentId ? <Link className="lnk" href={`/faculty/${place.id}`}>Teachers</Link> : null}
          </div>
        ) : null}
      </div>
      {g.kind === 'course' && g.about ? <p style={{ margin: '12px 0 0', whiteSpace: 'pre-line' }}>{g.about}</p> : null}
      {member ? (
        <>
          <div className="lbl">{g.kind === 'course' ? 'Study groups' : `Circles in this ${g.parentId ? 'circle' : 'group'}`}</div>
          <div className="circles">
            {circles.map((c) => (
              <Link key={c.id} href={`/g/${c.id}`}><b>{c.name}</b> {c.count}{c.count < 3 ? ' · forming' : ''}</Link>
            ))}
            <Link className="add" href={`/g/${g.id}/circle`}>{g.kind === 'course' ? '+ Start a study group' : '+ Start a circle'}</Link>
          </div>
          {!g.parentId && g.kind !== 'course' ? (
            <>
              <div className="lbl">From the yearbook</div>
              <div className="circles">
                {yearbook.map((c) => (
                  <Link key={c.id} href={`/g/${c.id}`}><b>{c.name}</b> {c.count}</Link>
                ))}
                <Link className="add" href={`/g/${g.id}/circle?yearbook=1`}>+ Club or team</Link>
              </div>
            </>
          ) : null}
          {g.hourWhen && g.kind !== 'course' ? (
            <div className="notice" style={{ marginTop: 14 }}>
              <b>Homeroom hour</b>
              <span>{g.hourWhen}. A weekly drop-in call. We’ll remind you 10 minutes before.</span>
            </div>
          ) : null}
          {tab ? (
            <div className="tabs">
              {[
                ['', 'Conversation'],
                ['board', 'Board'],
                ['events', 'Events'],
                ['photos', 'Photos'],
                ['forum', 'Forum'],
                ['live', 'Live'],
              ].map(([k, l]) => (
                <Link key={k} href={`/g/${g.id}${k ? `?t=${k}` : ''}`} className={tab === (k || 'talk') ? 'on' : ''}>{l}</Link>
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </>
  );
}
