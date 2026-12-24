// Everything the server code can read from Cloudflare: bindings (wrangler.jsonc) and secrets.
export type Env = CloudflareEnv & {
  ANTHROPIC_API_KEY?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  VAPID_PRIVATE_KEY?: string;
  ADMIN_LOCAL?: string;
  ADMIN_USERNAME?: string;
  ADMIN_PASSWORD?: string;
  INTERNAL_SECRET?: string;
};

export const siteUrl = (env: Env) => (env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
export const nowIso = () => new Date().toISOString();
