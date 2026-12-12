import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createSignedUuid, verifyToken } from '../worker/token.js';

if (!existsSync('.dev.vars')) {
  writeFileSync('.dev.vars', 'SIGNING_KEY=' + randomBytes(32).toString('hex') + '\n', { mode: 0o600, flag: 'wx' });
}
const { SIGNING_KEY } = parseEnv(readFileSync('.dev.vars', 'utf8'));
mkdirSync('private', { recursive: true, mode: 0o700 });
function demoToken(path) {
  const token = existsSync(path) && readFileSync(path, 'utf8');
  if (token && verifyToken(token, SIGNING_KEY)) return token;
  const fresh = createSignedUuid(SIGNING_KEY);
  writeFileSync(path, fresh, { mode: 0o600 });
  return fresh;
}

const token = demoToken('private/demo-token');
const soloToken = demoToken('private/demo-solo-token');
const local = ['d1', 'execute', 'DB', '--local'];
const [{ results: columns }] = JSON.parse(execFileSync('wrangler', [
  ...local, '--command=PRAGMA table_info(invitations)', '--json',
], { encoding: 'utf8' }));
const files = ['schema.sql'];
if (columns.length) {
  const existing = new Set(columns.map(column => column.name));
  if (!existing.has('allows_plus_one')) files.push('migrations/0001_plus_one.sql');
  if (!existing.has('last_visited_at')) files.push('migrations/0002_last_visited_at.sql');
}
const sql = files.map(file => readFileSync(file, 'utf8')).join('\n') + `
INSERT OR IGNORE INTO invitations (signed_uuid, name, allows_plus_one) VALUES
  ('${token}', 'Olunia & Štefan', 1),
  ('${soloToken}', 'Ján', 0);
`;
writeFileSync('private/demo.sql', sql, { mode: 0o600 });
execFileSync('wrangler', [...local, '--file=private/demo.sql'], { stdio: 'inherit' });
console.log('Demo invitation: http://localhost:8787/' + token);
console.log('Solo invitation: http://localhost:8787/' + soloToken);
