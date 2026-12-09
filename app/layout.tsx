import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'PriceWatch — Grocery Receipt & Shelf-Tag Ledger',
  description:
    'Mobile-first client-side app for crowdsourcing grocery store receipts, redacting sensitive info, running in-browser OCR, tracking shelf-tag price mismatches, and exporting shareable PNG cards.',
  openGraph: {
    title: 'PriceWatch — Grocery Receipt & Shelf-Tag Ledger',
    description:
      'Crowdsource grocery store receipts, verify digital shelf-tag pricing, and track price surges locally in your browser.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PriceWatch — Grocery Receipt & Shelf-Tag Ledger',
    description:
      'Crowdsource grocery store receipts, verify digital shelf-tag pricing, and track price surges locally in your browser.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${ibmPlexMono.variable}`}>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased selection:bg-amber-200" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
