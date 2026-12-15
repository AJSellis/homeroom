import { and, asc, eq, gt, inArray, lt, ne } from 'drizzle-orm';
import { getUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { ROOM_CAP, iceServers, roomFor } from '@/lib/rooms';

export const dynamic = 'force-dynamic';

const STALE_MS = 12_000;
const bad = (msg: string, status = 400) => Response.json({ error: msg }, { status });

/**
 * Signaling for our own video rooms. Browsers connect to each other directly
 * (WebRTC); this route only passes the connection offers between them.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await getUser();
  if (!u) return bad('Sign in first', 401);
  const { id } = await params;
  const room = await roomFor(u, id);
  if (!room) return bad('Not found', 404);
  const body = (await req.json().catch(() => ({}))) as { op?: string; peerId?: string; to?: string; kind?: string; data?: Record<string, unknown> };
  const d = await db();
  const fresh = new Date(Date.now() - STALE_MS);
  await d.delete(schema.roomPeers).where(and(eq(schema.roomPeers.roomId, id), lt(schema.roomPeers.lastSeen, fresh)));
  if (room.r.endedAt) return Response.json({ ended: true });

  const mine = async () => {
    if (!body.peerId || !/^[0-9a-f-]{36}$/.test(body.peerId)) return null;
    const [p] = await d.select().from(schema.roomPeers).where(and(eq(schema.roomPeers.id, body.peerId), eq(schema.roomPeers.roomId, id), eq(schema.roomPeers.userId, u.id)));
    return p ?? null;
  };

  if (body.op === 'join') {
    const here = await d.select({ id: schema.roomPeers.id }).from(schema.roomPeers).where(eq(schema.roomPeers.roomId, id));
    if (here.length >= ROOM_CAP) return bad(`This room is full (${ROOM_CAP} people).`, 409);
    const [p] = await d.insert(schema.roomPeers).values({ roomId: id, userId: u.id, name: u.name }).returning();
    return Response.json({ peerId: p.id, joinedAt: p.joinedAt, iceServers: iceServers() });
  }

  const me = await mine();
  if (!me) return Response.json({ gone: true });

  if (body.op === 'poll') {
    await d.update(schema.roomPeers).set({ lastSeen: new Date() }).where(eq(schema.roomPeers.id, me.id));
    const peers = await d
      .select({ id: schema.roomPeers.id, name: schema.roomPeers.name, userId: schema.roomPeers.userId, joinedAt: schema.roomPeers.joinedAt })
      .from(schema.roomPeers)
      .where(and(eq(schema.roomPeers.roomId, id), ne(schema.roomPeers.id, me.id), gt(schema.roomPeers.lastSeen, fresh)));
    const signals = await d.select().from(schema.roomSignals).where(eq(schema.roomSignals.toPeer, me.id)).orderBy(asc(schema.roomSignals.createdAt));
    if (signals.length) await d.delete(schema.roomSignals).where(inArray(schema.roomSignals.id, signals.map((s) => s.id)));
    return Response.json({ me: { joinedAt: me.joinedAt }, peers, signals: signals.map((s) => ({ from: s.fromPeer, kind: s.kind, data: s.data })) });
  }

  if (body.op === 'signal') {
    if (!body.to || !/^[0-9a-f-]{36}$/.test(body.to) || !['offer', 'answer', 'bye'].includes(String(body.kind))) return bad('Bad signal');
    if (JSON.stringify(body.data ?? {}).length > 60_000) return bad('Too large');
    await d.insert(schema.roomSignals).values({ roomId: id, fromPeer: me.id, toPeer: body.to, kind: String(body.kind), data: body.data ?? {} });
    return Response.json({ ok: true });
  }

  if (body.op === 'leave') {
    await d.delete(schema.roomPeers).where(eq(schema.roomPeers.id, me.id));
    await d.delete(schema.roomSignals).where(eq(schema.roomSignals.toPeer, me.id));
    return Response.json({ ok: true });
  }
  return bad('Unknown op');
}
