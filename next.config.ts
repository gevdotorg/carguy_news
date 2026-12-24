import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Cache Components is off: it is not fully supported on Cloudflare yet.
  // Pages are still prerendered (generateStaticParams) and new stories render on demand.
  async redirects() {
    // Old/short links without a language
    return [
      { source: '/news', destination: '/en/news', permanent: false },
      { source: '/news/:slug', destination: '/en/news/:slug', permanent: false },
      { source: '/calendar', destination: '/en/calendar', permanent: false },
    ];
  },
};

export default nextConfig;

// Lets `next dev` use Cloudflare bindings (database, secrets) once we add them
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';
initOpenNextCloudflareForDev();
