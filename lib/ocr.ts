import 'server-only';
import { env } from '@/lib/env';
import { log } from '@/lib/log';

/**
 * Read names from a yearbook page photo with Claude. Returns [] when no API key is set,
 * so the rest of the flow (typed names, class lists) keeps working.
 */
export async function namesFromPage(base64: string, mime: string): Promise<{ name: string; thenName?: string }[]> {
  if (!env.ANTHROPIC_API_KEY) return [];
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
        max_tokens: 4000,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: mime, data: base64 } },
              {
                type: 'text',
                text: 'This is a page from a school or camp yearbook. List every student name printed on it, one per line, as "First Last". If a nickname or other name appears, put it in parentheses after. Output only the names, nothing else. If there are no student names, output nothing.',
              },
            ],
          },
        ],
      }),
    });
    if (!res.ok) {
      log.warn('ocr.failed', { status: res.status });
      return [];
    }
    const j = (await res.json()) as { content?: { type: string; text?: string }[] };
    const text = (j.content || []).map((c) => c.text || '').join('\n');
    const { parseNames } = await import('@/lib/hr');
    return parseNames(text);
  } catch (e) {
    log.warn('ocr.error', { error: String(e) });
    return [];
  }
}
