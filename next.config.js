/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: { ignoreDuringBuilds: true },
  reactStrictMode: true,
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
