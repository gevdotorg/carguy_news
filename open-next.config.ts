// Cloudflare adapter settings (https://opennext.js.org/cloudflare)
import { defineCloudflareConfig } from '@opennextjs/cloudflare';
import kvIncrementalCache from '@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache';

export default defineCloudflareConfig({
  // Prerendered pages and pages rendered on demand (new stories) are stored in Workers KV.
  incrementalCache: kvIncrementalCache,
  enableCacheInterception: true,
});
