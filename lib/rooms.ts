import 'server-only';
import { and, eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { access, getGroup } from '@/lib/hr';
import type { User } from '@/lib/auth/session';

export const ROOM_CAP = 8;

/** Who may enter: members of the room's group, or people in the room's chat. */
export async function roomFor(u: User, id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const d = await db();
  const [r] = await d.select().from(schema.rooms).where(eq(schema.rooms.id, id));
  if (!r) return null;
  if (r.groupId) {
    const g = await getGroup(r.groupId);
    if (!g) return null;
    const a = await access(u, g);
    return a.member ? { r, g, admin: a.admin || r.createdBy === u.id } : null;
  }
  if (r.conversationId) {
    const [m] = await d.select().from(schema.convMembers).where(and(eq(schema.convMembers.conversationId, r.conversationId), eq(schema.convMembers.userId, u.id)));
    return m ? { r, g: null, admin: r.createdBy === u.id } : null;
  }
  return null;
}

export function iceServers() {
  const list: { urls: string | string[]; username?: string; credential?: string }[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  // A TURN relay makes calls work behind strict office and hotel firewalls.
  if (process.env.TURN_URL) list.push({ urls: process.env.TURN_URL.split(','), username: process.env.TURN_USERNAME, credential: process.env.TURN_CREDENTIAL });
  return list;
}
