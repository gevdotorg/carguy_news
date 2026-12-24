import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="section"><div className="wrap">
      <h1 className="page-title">Page not found · Էջը չի գտնվել</h1>
      <Link className="btn ghost" href="/">← Home · Գլխավոր</Link>
    </div></main>
  );
}
