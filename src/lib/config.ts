// Public site settings (set in .env.local / hosting settings).
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
// Telegram bot username without @ (from @BotFather). Empty = "coming soon" note.
export const TELEGRAM_BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT || '';
