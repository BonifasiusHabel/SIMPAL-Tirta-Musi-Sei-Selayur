import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'Sistem Informasi IPAL — Perumda Tirta Musi Palembang',
    template: '%s | Sistem Informasi IPAL Tirta Musi',
  },
  description:
    'Sistem Informasi Instalasi Pengolahan Air Limbah (IPAL) Perumda Tirta Musi Palembang.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icons/icon.svg',
    apple: '/icons/icon.svg',
  },
};

export const viewport: Viewport = {
  themeColor: '#0369A1',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
