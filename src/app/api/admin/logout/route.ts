import { sessionCookie } from '@/server/access';

export async function POST(req: Request) {
  return Response.json({ ok: true }, { headers: { 'Set-Cookie': sessionCookie(req, '', 0) } });
}
