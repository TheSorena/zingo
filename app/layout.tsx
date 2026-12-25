import './globals.css';
import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { Toaster } from 'sonner';

const pinar = localFont({
  src: [
    { path: '../public/fonts/Pinar-Regular.ttf', weight: '400' },
    { path: '../public/fonts/Pinar-Medium.ttf', weight: '500' },
    { path: '../public/fonts/Pinar-Bold.ttf', weight: '700' },
    { path: '../public/fonts/Pinar-ExtraBold.ttf', weight: '800' },
  ],
  display: 'swap',
  preload: true,
});

export const metadata: Metadata = {
  title: 'پنل ادمین زینگو',
  description: 'پنل مدیریت زینگو',
  robots: { index: false, follow: false },
  icons: [{ rel: 'icon', url: '/favicon.ico?v=2' }],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className="dark" suppressHydrationWarning>
      <body suppressHydrationWarning className={pinar.className}>
        {children}
        <Toaster richColors position="top-center" dir="rtl" />
      </body>
    </html>
  );
}
