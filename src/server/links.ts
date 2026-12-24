// Instagram's app shares links like https://www.instagram.com/share/EP7Nvib5G (or /share/reel/…, /share/p/…),
// which only redirect to the real post. Follow the redirects to get the post link.
const SHARE = /^https:\/\/(?:www\.)?instagram\.com\/share\//i;

export async function resolveShareLink(link: string): Promise<string> {
  if (!SHARE.test(link)) return link;
  let url = link;
  for (let i = 0; i < 4 && SHARE.test(url); i++) {
    const res = await fetch(url, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TheCarGuyNews/1.0)' }, signal: AbortSignal.timeout(8000) });
    const next = res.headers.get('location');
    if (!next) break;
    url = new URL(next, url).toString();
  }
  if (SHARE.test(url)) throw new Error('Could not open this Instagram share link. Open the post in a browser and copy its address (instagram.com/p/… or /reel/…)');
  return url;
}
