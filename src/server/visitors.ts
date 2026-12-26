// Visitor numbers for the admin, from Cloudflare Web Analytics (no cookies, real browsers only).
// Read through Cloudflare's GraphQL API with a read-only token (secret CF_ANALYTICS_TOKEN).
const HOST = 'thecarguyarm.com';
const DAY = 864e5;

type Group = { count: number; sum?: { visits: number }; dimensions?: Record<string, string> };
export type Visitors =
  | { ready: false; reason: string }
  | {
      ready: true;
      today: { visits: number; views: number };
      week: { visits: number; views: number };
      days: { date: string; visits: number }[];
      pages: { path: string; views: number }[];
      from: { host: string; visits: number }[];
      countries: { name: string; visits: number }[];
    };

const QUERY = `query ($acct: String!, $week: Time!, $today: Time!, $now: Time!, $host: String!) {
  viewer { accounts(filter: { accountTag: $acct }) {
    today: rumPageloadEventsAdaptiveGroups(limit: 1, filter: { datetime_geq: $today, datetime_lt: $now, requestHost: $host }) { count sum { visits } }
    week: rumPageloadEventsAdaptiveGroups(limit: 1, filter: { datetime_geq: $week, datetime_lt: $now, requestHost: $host }) { count sum { visits } }
    days: rumPageloadEventsAdaptiveGroups(limit: 8, orderBy: [date_ASC], filter: { datetime_geq: $week, datetime_lt: $now, requestHost: $host }) { count sum { visits } dimensions { date } }
    pages: rumPageloadEventsAdaptiveGroups(limit: 6, orderBy: [count_DESC], filter: { datetime_geq: $week, datetime_lt: $now, requestHost: $host }) { count dimensions { requestPath } }
    from: rumPageloadEventsAdaptiveGroups(limit: 6, orderBy: [sum_visits_DESC], filter: { datetime_geq: $week, datetime_lt: $now, requestHost: $host }) { count sum { visits } dimensions { refererHost } }
    countries: rumPageloadEventsAdaptiveGroups(limit: 5, orderBy: [sum_visits_DESC], filter: { datetime_geq: $week, datetime_lt: $now, requestHost: $host }) { count sum { visits } dimensions { countryName } }
  } }
}`;

export async function getVisitors(env: CloudflareEnv): Promise<Visitors> {
  const e = env as unknown as Record<string, string | undefined>;
  const token = e.CF_ANALYTICS_TOKEN, acct = e.CF_ACCOUNT_ID;
  if (!token || !acct) return { ready: false, reason: 'no-token' };

  const now = Date.now();
  // "Today" is the Yerevan day (UTC+4); "week" is the last 7 days
  const todayStart = Math.floor((now + 4 * 3600e3) / DAY) * DAY - 4 * 3600e3;
  const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: QUERY, variables: {
      acct, host: HOST,
      week: new Date(now - 7 * DAY).toISOString(), today: new Date(todayStart).toISOString(), now: new Date(now).toISOString(),
    } }),
    signal: AbortSignal.timeout(8000),
  });
  const body = (await res.json().catch(() => null)) as { data?: { viewer: { accounts: Record<string, Group[]>[] } }; errors?: { message: string }[] } | null;
  if (!res.ok || body?.errors?.length || !body?.data) {
    return { ready: false, reason: body?.errors?.[0]?.message?.slice(0, 160) || `Cloudflare answered ${res.status}` };
  }
  const a = body.data.viewer.accounts[0] ?? {};
  const tot = (g?: Group[]) => ({ visits: g?.[0]?.sum?.visits ?? 0, views: g?.[0]?.count ?? 0 });
  const dim = (g: Group | undefined, k: string) => g?.dimensions?.[k] ?? '';
  return {
    ready: true,
    today: tot(a.today),
    week: tot(a.week),
    days: (a.days ?? []).map(g => ({ date: dim(g, 'date'), visits: g.sum?.visits ?? 0 })),
    pages: (a.pages ?? []).map(g => ({ path: dim(g, 'requestPath') || '/', views: g.count })),
    from: (a.from ?? []).map(g => ({ host: dim(g, 'refererHost'), visits: g.sum?.visits ?? 0 }))
      .filter(r => r.host !== HOST && r.host !== `www.${HOST}`),
    countries: (a.countries ?? []).map(g => ({ name: dim(g, 'countryName') || '?', visits: g.sum?.visits ?? 0 })),
  };
}
