import type { Metadata } from 'next';
import { THEME_SCRIPT } from '@/lib/theme';
import '@/styles/base.css';
import '@/styles/site.css';
import '@/styles/admin.css';

export const metadata: Metadata = { title: 'Admin — The Car Guy', robots: { index: false, follow: false } };

export default function AdminLayout({ children }: LayoutProps<'/admin'>) {
  return (
    <html lang="hy" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /></head>
      <body className="page admin">{children}</body>
    </html>
  );
}
