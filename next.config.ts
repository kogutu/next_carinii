import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // proxy.ts dostaje adres żądania bez podmiany 127.0.0.1 na localhost (inaczej pętla na karcie produktu)
  skipProxyUrlNormalize: true,
  images: {
    // USUŃ TĘ LINIĘ - jest deprecated:
    // domains: ['wsrv.nl', "sklep.carinii.com.pl", "carinii.com.pl", 'images.weserv.nl'],

    formats: ['image/webp', 'image/avif'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'wsrv.nl',
      },
      {
        protocol: 'https',
        hostname: 'sklep.carinii.com.pl',
      },
      {
        // adresy z Magento z podwójnym ukośnikiem (https://sklep.carinii.com.pl//media/...) — Vercel
        // nie dopasowuje ich do pathname domyślnego wzorca
        protocol: 'https',
        hostname: 'sklep.carinii.com.pl',
        pathname: '//**',
      },
      {
        protocol: 'https',
        hostname: 'carinii.com.pl',
      },
      {
        protocol: 'https',
        hostname: 'images.weserv.nl',
      },
    ],
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  compress: true,
  // Roboty z tej listy dostają pełny HTML naraz, z metadanymi (title, description, canonical, og:*) w <head>.
  // Zwykli użytkownicy nadal dostają strumieniowanie z szybkim szkieletem strony. Domyślna lista Next.js
  // nie zawiera samego Googlebota (wykonuje JS), ale metadane w <head> są pewniejsze niż doczytywane w <body>.
  htmlLimitedBots:
    /[\w-]+-Google|Google-[\w-]+|Googlebot|GoogleOther|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|TelegramBot|Pinterest|SkypeUriPreview|Yeti|googleweblight/i,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Permissions-Policy', value: 'geolocation=(), microphone=()' },
        ],
      },
    ]
  },
  async redirects() {
    return [
      // wewnętrzna, cache'owana trasa karty produktu (proxy.ts) — publiczny adres produktu to /<slug>.html
      { source: '/produkt/:slug', destination: '/:slug', permanent: true },
      // stara strona kontaktowa z Magento — kontakt jest pod /kontakt
      { source: '/contact', destination: '/kontakt', permanent: true },
      // dawne kategorie Maison z Magento — strefa Maison ma własne strony (tymczasowe przekierowanie na czas wdrożenia)
      { source: '/maison-carinii.html', destination: '/maison', permanent: false },
      { source: '/maison-carinii/kozaki.html', destination: '/maison/kozaki', permanent: false },
      { source: '/maison-carinii/botki.html', destination: '/maison/botki', permanent: false },
    ]
  },
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
}

export default nextConfig