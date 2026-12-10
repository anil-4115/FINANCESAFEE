// Vercel reads this at build time. The application still uses plain JavaScript.
// Only the public Render service URL belongs here, never an Atlas connection string.
const backend = (process.env.RENDER_API_ORIGIN || '').trim();
if (!/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.onrender\.com\/?$/i.test(backend)) {
  throw new Error('Set RENDER_API_ORIGIN to the HTTPS root URL of the Render service, with no path.');
}
const origin = backend.replace(/\/$/, '');

export const config = {
  framework: null,
  installCommand: 'npm ci',
  buildCommand: 'node --check public/app.js',
  outputDirectory: 'public',
  rewrites: [
    { source: '/api/:path*', destination: origin + '/api/:path*' }
  ],
  headers: [
    {
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'Content-Security-Policy', value: "default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'" }
      ]
    },
    {
      source: '/api/:path*',
      headers: [{ key: 'Cache-Control', value: 'no-store' }]
    }
  ]
};
