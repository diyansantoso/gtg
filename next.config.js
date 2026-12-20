/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: { ignoreDuringBuilds: true },
  reactStrictMode: true,
  // Service worker & manifest tidak boleh di-cache browser agar
  // update aplikasi selalu terdeteksi saat dibuka.
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-store, no-cache, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        // Widget bot + tracker traffic: selalu validasi ulang agar
        // browser pengunjung tidak terjebak versi lama.
        source: "/gtg-bot-widget.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, must-revalidate, max-age=0" },
        ],
      },
      {
        source: "/api/traffic",
        headers: [
          { key: "Cache-Control", value: "no-store, no-cache, must-revalidate, max-age=0" },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
    ];
  },
  // Rute lama /nota diganti /invoice (masih tahap trial); redirect
  // permanen agar tautan lama yang terlanjur dibagikan tetap sampai.
  async redirects() {
    return [
      { source: "/nota", destination: "/invoice", permanent: true },
      { source: "/nota/baru", destination: "/invoice/baru", permanent: true },
      { source: "/nota/detail/:id", destination: "/invoice/detail/:id", permanent: true },
      { source: "/nota/edit/:id", destination: "/invoice/edit/:id", permanent: true },
      { source: "/nota/:token", destination: "/invoice/:token", permanent: true },
    ];
  },
};
module.exports = nextConfig;
