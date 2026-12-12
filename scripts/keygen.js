import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';

mkdirSync('private', { recursive: true, mode: 0o700 });
const secrets = { SIGNING_KEY: randomBytes(32).toString('hex') };
writeFileSync('private/secrets.json', JSON.stringify(secrets) + '\n', { flag: 'wx', mode: 0o600 });
console.log('Created private/secrets.json. Back it up securely before printing invitations.');
