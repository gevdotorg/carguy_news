import 'server-only';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';

// Local development storage: JSON files in src/data.
// In production this is replaced by the Cloudflare database (and the admin sits behind a login).
const DATA = join(process.cwd(), 'src/data');
export const canWrite = () => process.env.NODE_ENV === 'development';

export async function readJson<T>(file: string, fallback: T): Promise<T> {
  try { return JSON.parse(await readFile(join(DATA, file), 'utf8')); } catch { return fallback; }
}
export async function writeJson(file: string, data: unknown) {
  const path = join(DATA, file), tmp = path + '.tmp';
  await writeFile(tmp, JSON.stringify(data, null, 1));
  await rename(tmp, path);
}

/** Only accept saves from this site's own pages. */
export function sameOrigin(req: Request) {
  const origin = req.headers.get('origin');
  return !origin || origin === new URL(req.url).origin;
}
