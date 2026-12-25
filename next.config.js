/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: { ignoreDuringBuilds: true },
  images: { unoptimized: true },
  async redirects() {
    const dl = 'https://zingo-official.vercel.app/';
    return [{ source: '/', destination: dl, permanent: false }, ...['/favorites', '/help', '/movie', '/privacy', '/search', '/settings', '/share', '/series', '/serie/:id']
      .map((source) => ({ source, destination: dl, permanent: false }))];
  },
  async headers() {
    return [{
      source: '/admin/:path*',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'Cache-Control', value: 'no-store' },
      ],
    }];
  },
};
module.exports = nextConfig;
