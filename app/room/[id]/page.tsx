import { notFound } from 'next/navigation';
import { Shell, Back } from '@/components/Shell';
import { VideoRoom } from '@/components/VideoRoom';
import { requireUser } from '@/lib/auth/session';
import { fmtWhen } from '@/lib/hr';
import { roomFor, ROOM_CAP } from '@/lib/rooms';
import { endRoom } from '@/lib/actions/faculty';

export const dynamic = 'force-dynamic';

export default async function Room({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  const { id } = await params;
  const room = await roomFor(u, id);
  if (!room) notFound();
  const { r, g, admin } = room;
  const back = g ? `/g/${g.id}?t=live` : `/c/${r.conversationId}`;
  const early = r.startsAt && r.startsAt.getTime() - Date.now() > 15 * 60_000;
  return (
    <Shell>
      <Back href={back}>{g ? g.name : 'Chat'}</Back>
      <div className="gh">
        <div>
          <h1 className="t1" style={{ fontSize: 30 }}>{r.title}</h1>
          <small>{g ? `${g.name} • ` : ''}Up to {ROOM_CAP} on camera</small>
        </div>
        {admin && !r.endedAt ? (
          <form action={endRoom} style={{ paddingTop: 8 }}><input type="hidden" name="roomId" value={r.id} /><button className="lnk">End for everyone</button></form>
        ) : null}
      </div>
      {r.endedAt ? (
        <div className="empty"><h3>This room has ended</h3><p>Start a new one from the {g ? 'Live tab' : 'chat'}.</p></div>
      ) : early ? (
        <div className="empty"><h3>Opens {fmtWhen(r.startsAt!)}</h3><p>Come back 15 minutes before. Everyone in the group gets a notification.</p></div>
      ) : (
        <VideoRoom roomId={r.id} myName={u.name} back={back} />
      )}
      <p className="foot">Video goes straight between the people in the room. Homeroom doesn’t record or store it.</p>
    </Shell>
  );
}
