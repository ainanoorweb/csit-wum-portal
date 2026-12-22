import type { Metadata, Viewport } from 'next';
import { Anton, Space_Grotesk } from 'next/font/google';
import './globals.css';

const anton = Anton({ subsets: ['latin'], weight: '400', variable: '--font-anton', display: 'swap' });
const grotesk = Space_Grotesk({ subsets: ['latin'], variable: '--font-grotesk', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Portal | Institute of CS & IT', template: '%s | CS & IT Portal' },
  description: 'Student, teacher and HOD portal of the Institute of CS & IT, The Women University Multan.',
  robots: { index: false, follow: false },
  icons: { icon: '/brand/crest@96.webp' },
};
export const viewport: Viewport = { themeColor: '#356bff', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${anton.variable} ${grotesk.variable}`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
