import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createSignedUuid } from '../worker/token.js';

const configPath = 'wrangler.jsonc';
const config = JSON.parse(readFileSync(configPath, 'utf8'));
const [db] = config.d1_databases;
const secretsFile = 'private/secrets.json';
const firstDeploy = db.database_id === '00000000-0000-0000-0000-000000000000';

function cf(...args) {
  const output = execFileSync('cf', args, { stdio: ['inherit', 'pipe', 'inherit'], encoding: 'utf8' });
  const data = JSON.parse(output);
  if (data.success === false) throw new Error('Cloudflare rejected ' + args[0] + ' ' + args[1]);
  return data.result ?? data;
}

function checkName(resources, name) {
  if (!Array.isArray(resources) || resources.length >= 100) {
    throw new Error('Could not verify if the name is available. Check the Cloudflare dashboard.');
  }
  if (resources.some(item => item.name === name || item.id === name)) {
    throw new Error(`The name "${name}" is already in use. No changes made.`);
  }
}

async function deploy() {
  const dryRun = process.argv.includes('--dry-run');
  await import('./assets.js');
  if (dryRun) {
    execFileSync('cf', ['deploy', '--dry-run'], { stdio: 'inherit' });
    return;
  }
  if (firstDeploy) {
    const workers = cf('workers', 'scripts', 'search', '--name', config.name, '--per-page', '100');
    checkName(workers.scripts ?? workers, config.name);
    const databases = cf('d1', 'list', '--name', db.database_name, '--per-page', '100');
    checkName(databases.databases ?? databases, db.database_name);
    if (!existsSync(secretsFile)) await import('./keygen.js');
  }

  // Never silently replace the key for links which may have already been printed.
  const { SIGNING_KEY } = JSON.parse(readFileSync(secretsFile, 'utf8'));
  createSignedUuid(SIGNING_KEY);
  if (process.env.SIGNING_KEY && process.env.SIGNING_KEY !== SIGNING_KEY) {
    throw new Error('SIGNING_KEY differs from the production key in private/secrets.json.');
  }
  if (firstDeploy) {
    const created = cf('d1', 'create', '--name', db.database_name);
    if (created.name !== db.database_name || !/^[0-9a-f-]{36}$/i.test(created.uuid)) {
      throw new Error('Check the new D1 database ID in Cloudflare before continuing.');
    }
    const original = readFileSync(configPath, 'utf8');
    writeFileSync(configPath, original.replace(db.database_id, created.uuid));
    db.database_id = created.uuid;
    console.log(`Created D1 database ${db.database_name}. Saved its ID in ${configPath}.`);
  }
  // The schema is idempotent so an interrupted first deployment can resume.
  const results = cf('d1', 'raw', db.database_id, '--sql', readFileSync('schema.sql', 'utf8'));
  if (!Array.isArray(results) || !results.length || results.some(result => result.success === false)) {
    throw new Error('Could not verify schema creation in D1.');
  }
  execFileSync('cf', ['deploy', '--no-provision', '--secrets-file', secretsFile], { stdio: 'inherit' });
}

deploy().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
