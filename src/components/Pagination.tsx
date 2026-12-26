import Link from 'next/link';

/** Page links: ‹ 1 … 4 5 6 … 12 ›. href(n) builds the link for page n. */
export default function Pagination({ page, pages, href, labels }: {
  page: number; pages: number; href: (n: number) => string; labels: { prev: string; next: string };
}) {
  if (pages <= 1) return null;
  const nums: (number | '…')[] = [];
  for (let n = 1; n <= pages; n++) {
    if (n === 1 || n === pages || Math.abs(n - page) <= 1) nums.push(n);
    else if (nums[nums.length - 1] !== '…') nums.push('…');
  }
  return (
    <nav className="pager" aria-label="Pagination">
      {page > 1 ? <Link className="pager-btn" href={href(page - 1)} rel="prev">‹ {labels.prev}</Link> : <span className="pager-btn off">‹ {labels.prev}</span>}
      {nums.map((n, i) => n === '…'
        ? <span key={`g${i}`} className="pager-gap">…</span>
        : n === page
          ? <span key={n} className="pager-num on" aria-current="page">{n}</span>
          : <Link key={n} className="pager-num" href={href(n)}>{n}</Link>)}
      {page < pages ? <Link className="pager-btn" href={href(page + 1)} rel="next">{labels.next} ›</Link> : <span className="pager-btn off">{labels.next} ›</span>}
    </nav>
  );
}
