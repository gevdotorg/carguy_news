import { getEnv, guardAdmin, noStore } from '@/server/next';
import { getVisitors } from '@/server/visitors';

// Visitor numbers for the admin card. Loaded on its own so a slow answer never holds up the page.
export async function GET(req: Request) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  try {
    return Response.json(await getVisitors(await getEnv()), { headers: noStore });
  } catch (err) {
    return Response.json({ ready: false, reason: (err as Error).message }, { headers: noStore });
  }
}
