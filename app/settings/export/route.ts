import { eq } from 'drizzle-orm';
import { getUser } from '@/lib/auth/session';
import { db, schema } from '@/lib/db';
import { myGroups } from '@/lib/hr';

export const dynamic = 'force-dynamic';

export async function GET() {
  const u = await getUser();
  if (!u) return new Response('Sign in first', { status: 401 });
  const d = await db();
  const groups = (await myGroups(u.id)).map((r) => r.g.name);
  const posts = await d.select({ body: schema.posts.body, at: schema.posts.createdAt }).from(schema.posts).where(eq(schema.posts.userId, u.id));
  const messages = await d.select({ body: schema.messages.body, at: schema.messages.createdAt }).from(schema.messages).where(eq(schema.messages.userId, u.id));
  const { id, isStaff, ...profile } = u;
  void id;
  void isStaff;
  return new Response(JSON.stringify({ profile, groups, posts, messages }, null, 2), {
    headers: { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="homeroom-data.json"' },
  });
}
