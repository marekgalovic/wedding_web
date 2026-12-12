import { defineWranglerConfig } from 'wrangler/experimental-config';

// The deployment script prepares this public directory before cf bundles the Worker.
export default defineWranglerConfig({ assetsDirectory: './dist' });
