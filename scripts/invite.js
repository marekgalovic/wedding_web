import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createSignedUuid } from '../worker/token.js';

export function generate(lines, origin, secret) {
  return lines.map((line, index) => {
    const [name, option = '+1', ...extra] = line.split('|').map(part => part.trim());
    if (!name || extra.length || !['solo', '+1'].includes(option)) {
      throw new Error(`Invalid invitation #${index + 1}. Use a name, optionally followed by | solo or | +1.`);
    }
    const signed_uuid = createSignedUuid(secret);
    return { name, allows_plus_one: option === '+1' ? 1 : 0, signed_uuid, url: origin + '/' + signed_uuid };
  });
}

export function inserts(rows) {
  return rows.map(({ name, signed_uuid, allows_plus_one }) =>
    `INSERT INTO invitations (signed_uuid, name, allows_plus_one) VALUES ('${signed_uuid}', '${name.replaceAll("'", "''")}', ${allows_plus_one});\n`
  ).join('');
}

if (import.meta.main) {
  const [base, input, batch] = process.argv.slice(2);
  if (!base || !input || !/^[a-zA-Z0-9_-]+$/.test(batch ?? '')) {
    throw new Error('Usage: npm run invite -- https://domain.com private/guests.txt batch-name');
  }
  const url = new URL(base);
  if (url.protocol !== 'https:' || url.href !== url.origin + '/') throw new Error('Use an HTTPS origin without a path.');
  const names = readFileSync(input, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (!names.length || names.some(name => name.includes('\0'))) throw new Error('Check the guest list.');
  const secret = process.env.SIGNING_KEY ?? JSON.parse(readFileSync('private/secrets.json', 'utf8')).SIGNING_KEY;
  const rows = generate(names, url.origin, secret);
  const dir = 'private/' + batch;
  mkdirSync('private', { recursive: true, mode: 0o700 });
  mkdirSync(dir, { mode: 0o700 }); // Refuse to overwrite a previously printed batch.
  writeFileSync(dir + '/invitations.sql', inserts(rows), { mode: 0o600 });
  const links = rows.map(({ name, url }) => `"${name.replaceAll('"', '""')}","${url}"\n`).join('');
  writeFileSync(dir + '/links.csv', 'name,url\n' + links, { mode: 0o600 });
  console.log(`Generated ${rows.length} invitations in ${dir}/links.csv and ${dir}/invitations.sql`);
}
