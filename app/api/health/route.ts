import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { hasEmail, showDevCodes } from '@/lib/env';

export const dynamic = 'force-dynamic';

export async function GET() {
  const email = hasEmail() ? 'resend' : 'none';
  try {
    const d = await db();
    await d.execute(sql`select 1`);
    return Response.json({ ok: true, email, demo: showDevCodes() });
  } catch {
    return Response.json({ ok: false, email }, { status: 503 });
  }
}
