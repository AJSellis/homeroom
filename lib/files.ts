import 'server-only';
import { db, schema } from '@/lib/db';

const MAX = 6 * 1024 * 1024;

/** Store an uploaded image in Postgres (base64). Returns the photo id, or null if it isn't an image. */
export async function savePhoto(f: unknown, opts: { userId: string; groupId?: string | null; albumId?: string | null; caption?: string | null; pairId?: string | null; pairSide?: string | null }) {
  if (!(f instanceof File) || !f.size || !/^image\//.test(f.type) || f.size > MAX) return null;
  const data = Buffer.from(await f.arrayBuffer()).toString('base64');
  const d = await db();
  const [p] = await d
    .insert(schema.photos)
    .values({ mime: f.type, data, userId: opts.userId, groupId: opts.groupId ?? null, albumId: opts.albumId ?? null, caption: opts.caption ?? null, pairId: opts.pairId ?? null, pairSide: opts.pairSide ?? null })
    .returning({ id: schema.photos.id });
  return p.id;
}

export const files = (fd: FormData, key: string) => fd.getAll(key).filter((f): f is File => f instanceof File && f.size > 0);
