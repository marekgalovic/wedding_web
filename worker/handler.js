import { verifyToken } from './token.js';

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};

function error(status) {
  return new Response(status === 404 ? 'Pozvánka sa nenašla.' : 'Skúste to, prosím, znova.', { status, headers });
}

async function readAnswers(request) {
  if (!request.body) return null;
  const buffer = new Uint8Array(4096);
  let length = 0;
  for await (const chunk of request.body) {
    if (chunk.length > buffer.length - length) return null;
    buffer.set(chunk, length);
    length += chunk.length;
  }
  try {
    return parseAnswers(JSON.parse(new TextDecoder().decode(buffer.subarray(0, length))));
  } catch {
    return null;
  }
}

function parseAnswers(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { attending, party = null, allergies = null, details = '', song = '' } = body;
  if (Object.keys(body).some(key => !['attending', 'party', 'allergies', 'details', 'song'].includes(key)) ||
      !['yes', 'no'].includes(attending) || ![null, 'solo', 'couple'].includes(party) ||
      ![null, 'yes', 'no'].includes(allergies) ||
      typeof details !== 'string' || details.length > 250 ||
      typeof song !== 'string' || song.length > 150) return null;

  if (attending === 'no') return ['no', null, null, null, null];
  return ['yes', party, allergies, allergies === 'yes' ? details.trim() || null : null, song.trim() || null];
}

export async function handleRequest(request, env, render, notFoundPage) {
  const url = new URL(request.url);
  const signedUuid = url.pathname.slice(1);
  const htmlHeaders = { ...headers, 'Content-Type': 'text/html; charset=utf-8' };
  const notFound = () => request.method === 'GET'
    ? new Response(notFoundPage, { status: 404, headers: htmlHeaders })
    : error(404);
  if (!['GET', 'PUT'].includes(request.method)) return error(405);
  try {
    if (!verifyToken(signedUuid, env.SIGNING_KEY)) return notFound();

    if (request.method === 'GET') {
      const guest = await env.DB.prepare(
        `UPDATE invitations SET last_visited_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE signed_uuid = ?1
         RETURNING name, allows_plus_one, attending, party, allergies, details, song`
      ).bind(signedUuid).first();
      if (!guest) return notFound();
      return render(guest, htmlHeaders);
    }

    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return error(403);
    if (request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json') return error(415);
    if (Number(request.headers.get('Content-Length')) > 4096) return error(413);
    const answers = await readAnswers(request);
    if (!answers) return error(400);

    const result = await env.DB.prepare(
      `UPDATE invitations SET attending = ?1,
         party = CASE
           WHEN ?1 = 'no' THEN NULL
           WHEN allows_plus_one = 0 THEN 'solo'
           ELSE COALESCE(?2, party, 'couple')
         END,
         allergies = ?3, details = ?4, song = ?5
       WHERE signed_uuid = ?6`
    ).bind(...answers, signedUuid).run();
    if (!result.meta.changes) return error(404);
    return new Response(null, { status: 204, headers });
  } catch {
    // Don't log the bearer URL or guest answers.
    return error(503);
  }
}
