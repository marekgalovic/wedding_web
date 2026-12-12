import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createHmac, randomBytes } from 'node:crypto';
import { generate, inserts } from '../scripts/invite.js';
import { createSignedUuid, verifyToken } from '../worker/token.js';
import { handleRequest } from '../worker/handler.js';

const secret = randomBytes(32).toString('hex');
const origin = 'https://wedding.example';
const notFoundPage = readFileSync('worker/404.html', 'utf8');

function send(env, token, answers, extraHeaders) {
  const body = JSON.stringify(answers);
  const request = new Request(origin + '/' + token, body && {
    method: 'PUT', body,
    headers: {
      'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(body)),
      Origin: origin, ...extraHeaders,
    },
  });
  return handleRequest(request, env, (guest, headers) => Response.json(guest, { headers }), notFoundPage);
}

test('links use all 64 characters of the UUIDv4 and HMAC', () => {
  const key = createSignedUuid(secret);
  assert.match(key, /^[A-Za-z0-9_-]{64}$/);
  const bytes = Buffer.from(key, 'base64url');
  assert.equal(bytes[6] >> 4, 4);
  assert.equal(bytes[8] >> 6, 2);
  assert.deepEqual(bytes.subarray(16), createHmac('sha256', Buffer.from(secret, 'hex')).update(bytes.subarray(0, 16)).digest());
  assert.equal(verifyToken(key, secret), true);
  assert.equal(verifyToken(key, '00'.repeat(32)), false);
  assert.throws(() => createSignedUuid('short'));
});

test('bad links, forged signatures and invalid payloads never query D1', async () => {
  let queries = 0;
  const env = { SIGNING_KEY: secret, DB: { prepare() { queries++; throw Error(); } } };
  const token = createSignedUuid(secret);
  const shortened = Buffer.from(token, 'base64url').subarray(0, 32).toString('base64url');
  const forge = value => value.slice(0, -1) + (value.endsWith('A') ? 'E' : 'A');
  for (const bad of ['', 'index.html', '.dev.vars', 'private/links.csv', 'x'.repeat(64),
    token + '/', token.slice(1), forge(token), shortened]) {
    const response = await send(env, bad);
    assert.equal(response.status, 404);
    assert.match(response.headers.get('Content-Type'), /^text\/html/);
    assert.match(response.headers.get('Cache-Control'), /no-store/);
    assert.equal(await response.text(), notFoundPage);
    assert.equal((await send(env, bad, { attending: 'yes' })).status, 404);
  }
  for (const bad of [null, {}, { attending: true }, { attending: 'no', name: 'other' },
    { attending: 'yes', party: 'group' }, { attending: 'yes', allergies: 'maybe' },
    { attending: 'yes', allows_plus_one: 1 },
    { attending: 'yes', details: 'x'.repeat(251) }, { attending: 'yes', song: 'x'.repeat(151) }]) {
    assert.equal((await send(env, token, bad)).status, 400);
  }
  assert.equal((await send(env, token, { attending: 'no' }, { Origin: 'https://other.example' })).status, 403);
  assert.equal((await send({ ...env, SIGNING_KEY: undefined }, token)).status, 503);
  assert.equal(queries, 0);
});

test('upgrading existing invitations keeps saved responses and allows a partner', t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec("CREATE TABLE invitations (party TEXT) STRICT; INSERT INTO invitations VALUES ('solo');");
  db.exec(readFileSync('migrations/0001_plus_one.sql', 'utf8'));
  assert.deepEqual({ ...db.prepare('SELECT * FROM invitations').get() }, { party: 'solo', allows_plus_one: 1 });
});

test('guest list permits a partner by default and rejects unknown options', () => {
  const rows = generate(['Ján', 'Ján | solo', 'Ján | +1'], origin, secret);
  assert.deepEqual(rows.map(row => row.name), ['Ján', 'Ján', 'Ján']);
  assert.deepEqual(rows.map(row => row.allows_plus_one), [1, 0, 1]);
  for (const bad of ['Ján | sol', 'Ján | solo | +1', '| solo']) {
    assert.throws(() => generate([bad], origin, secret), /Invalid invitation/);
  }
});

function setup(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(readFileSync('schema.sql', 'utf8'));
  const rows = generate(["Ján O'Connor & Ľudka", 'Ľubo | solo'], origin, secret);
  db.exec(inserts(rows));
  const [a, b] = rows.map(row => new URL(row.url).pathname.slice(1));
  assert.notEqual(a, b);
  assert.equal(rows[0].url, origin + '/' + rows[0].signed_uuid);
  // Adapt SQLite's numbered parameters and result shape to D1.
  const env = { SIGNING_KEY: secret, DB: { prepare(sql) {
    const stmt = db.prepare(sql);
    return { bind(...values) {
      const params = Object.fromEntries(values.map((v, i) => [i + 1, v]));
      return { first: () => stmt.get(params), run: () => ({ meta: stmt.run(params) }) };
    } };
  } } };
  const read = async token => (await send(env, token)).json();
  return { db, rows, a, b, env, read };
}

test('opening an invitation updates only its visit time, independently of RSVP saves', async t => {
  const { db, a, b, env, read } = setup(t);
  const visit = db.prepare('SELECT last_visited_at FROM invitations WHERE signed_uuid = ?');
  const lastVisit = token => visit.get(token).last_visited_at;
  assert.equal(lastVisit(a), null);
  assert.equal((await send(env, a)).status, 200);
  const first = lastVisit(a);
  assert.equal(new Date(first).toISOString(), first);

  // Use a known earlier time so the test doesn't depend on clock resolution.
  const earlier = '2000-01-01T00:00:00.000Z';
  db.prepare('UPDATE invitations SET last_visited_at = ? WHERE signed_uuid = ?').run(earlier, a);
  assert.equal((await send(env, a, { attending: 'yes', song: 'Imagine' })).status, 204);
  assert.equal(lastVisit(a), earlier);
  const guest = await read(a);
  assert.equal(guest.song, 'Imagine');
  assert.equal('last_visited_at' in guest, false);
  assert.ok(lastVisit(a) > earlier);
  assert.equal(lastVisit(b), null);
});

test('party defaults on acceptance and the invitation controls whether a partner is allowed', async t => {
  const { a, b, env, read } = setup(t);
  assert.equal((await read(a)).party, null);
  assert.equal((await read(b)).allows_plus_one, 0);
  await send(env, a, { attending: 'yes' });
  assert.equal((await read(a)).party, 'couple');
  await send(env, a, { attending: 'yes', party: 'solo' });
  await send(env, a, { attending: 'yes', song: 'Imagine' });
  assert.equal((await read(a)).party, 'solo');
  await send(env, b, { attending: 'yes' });
  assert.equal((await read(b)).party, 'solo');
  await send(env, b, { attending: 'yes', party: 'couple', allergies: 'no' });
  assert.equal((await read(b)).party, 'solo');
  assert.equal((await read(b)).allergies, 'no');
  await send(env, b, { attending: 'no' });
  assert.equal((await read(b)).party, null);
});

test('generated rows, isolated reads and writes, clearing hidden answers, and revocation', async t => {
  const { db, rows, a, b, env, read } = setup(t);
  const response = await send(env, a);
  assert.match(response.headers.get('Cache-Control'), /no-store/);
  assert.equal(response.headers.get('Referrer-Policy'), 'no-referrer');
  assert.equal((await response.json()).name, rows[0].name);
  const answers = { attending: 'yes', party: 'solo', allergies: 'yes', details: 'orechy', song: '"Imagine" & <3' };
  assert.equal((await send(env, a, answers)).status, 204);
  assert.deepEqual(await read(a), { name: rows[0].name, allows_plus_one: 1, ...answers });
  assert.equal((await read(b)).attending, null);
  await send(env, a, { ...answers, allergies: 'no', song: '' });
  assert.equal((await read(a)).details, null);
  assert.equal((await read(a)).song, null);
  await send(env, a, { ...answers, attending: 'no' });
  assert.deepEqual(await read(a), { name: rows[0].name, allows_plus_one: 1, attending: 'no', party: null, allergies: null, details: null, song: null });
  db.prepare('DELETE FROM invitations WHERE signed_uuid = ?').run(a);
  const revoked = await send(env, a);
  assert.equal(revoked.status, 404);
  assert.equal(await revoked.text(), notFoundPage);
  assert.equal((await send(env, a, answers)).status, 404);
});
