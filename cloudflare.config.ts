import { readFileSync } from 'node:fs';
import { bindings, defineConfig } from 'cf/config';

// Keep the Worker and database binding in sync with Wrangler's local configuration.
const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
const [db] = config.d1_databases;

export default defineConfig({
  worker: {
    name: config.name,
    compatibilityDate: config.compatibility_date,
    compatibilityFlags: config.compatibility_flags,
    entrypoint: config.main,
    env: { DB: bindings.d1({ name: db.database_name, id: db.database_id }) },
  },
});
