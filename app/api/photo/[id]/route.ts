import { eq } from 'drizzle-orm';
import { getUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { membership } from '@/lib/hr';

export const dynamic = 'force-dynamic';

/** Photos are private: group photos to members only, profile photos to signed-in people. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await getUser();
  if (!u) return new Response('Not found', { status: 404 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  const d = await db();
  const [p] = await d.select().from(schema.photos).where(eq(schema.photos.id, id));
  if (!p) return new Response('Not found', { status: 404 });
  if (p.groupId) {
    const m = await membership(u.id, p.groupId);
    if (!m || m.status !== 'active') return new Response('Not found', { status: 404 });
  }
  return new Response(Buffer.from(p.data, 'base64'), {
    headers: { 'Content-Type': p.mime, 'Cache-Control': 'private, max-age=86400' },
  });
}
