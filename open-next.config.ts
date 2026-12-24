// Cloudflare adapter settings (https://opennext.js.org/cloudflare)
import { defineCloudflareConfig } from '@opennextjs/cloudflare';
import staticAssetsIncrementalCache from '@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache';

export default defineCloudflareConfig({
  // Pages are prerendered at build time and served from Workers static assets.
  // When news starts arriving automatically we switch this to the KV cache (free) for revalidation.
  incrementalCache: staticAssetsIncrementalCache,
  enableCacheInterception: true,
});
