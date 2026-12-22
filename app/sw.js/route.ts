/**
 * Service worker GTG COMPUTER, disajikan sebagai route agar versi
 * cache mengikuti commit deploy: setiap build baru = versi baru,
 * cache lama otomatis dihapus saat aktivasi. File ini sendiri
 * tidak boleh di-cache browser (header no-store di bawah dan di
 * next.config.js) supaya update selalu terdeteksi saat aplikasi
 * dibuka.
 */
export const dynamic = "force-static";

const VERSION =
  (process.env.VERCEL_GIT_COMMIT_SHA || "").slice(0, 12) ||
  process.env.VERCEL_DEPLOYMENT_ID ||
  "dev";

const SW_SOURCE = `
// GTG COMPUTER service worker — versi ${VERSION}
const VERSION = ${JSON.stringify(VERSION)};
const SHELL_CACHE = "gtg-shell-" + VERSION;
const STATIC_CACHE = "gtg-static-" + VERSION;
const FONT_CACHE = "gtg-fonts-" + VERSION;
const KNOWN_CACHES = [SHELL_CACHE, STATIC_CACHE, FONT_CACHE];

// Kerangka aplikasi yang di-precache. Tautan publik invoice/RAB
// TIDAK masuk daftar ini dan tidak pernah di-cache (selalu segar).
const PRECACHE = ["/", "/login", "/manifest.webmanifest", "/icon.svg"];
const APP_ROUTES = ["/", "/login", "/daftar", "/pekerjaan", "/jadwal", "/rab", "/invoice", "/tanda-terima", "/produk-jasa", "/produk", "/jasa", "/pelanggan", "/laporan", "/traffic", "/bot-ai", "/pengguna", "/pengaturan"];

function isAppRoute(pathname) {
  if (APP_ROUTES.includes(pathname)) return true;
  // Sub-rute aplikasi: /invoice/baru, /invoice/detail/x, /rab/edit/x, dst.
  // Token publik (/invoice/<token>, /rab/<token>) bukan rute aplikasi.
  return /^\\/(invoice|rab|tanda-terima)\\/(baru|detail|edit)(\\/|$)/.test(pathname);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .catch(() => undefined)
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Hapus semua cache versi lama.
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith("gtg-") && !KNOWN_CACHES.includes(k))
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Font Google: stale-while-revalidate.
  if (url.origin === "https://fonts.googleapis.com" || url.origin === "https://fonts.gstatic.com") {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        const network = fetch(req).then((res) => {
          if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
          return res;
        }).catch(() => cached);
        return cached || network;
      })
    );
    return;
  }

  // Selain origin sendiri (Supabase API dll.): selalu jaringan,
  // tidak pernah di-cache — status pembayaran/tanda tangan segar.
  if (url.origin !== self.location.origin) return;
  // API internal dan service worker sendiri: selalu jaringan.
  if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return;

  // Aset statis Next.js ber-hash: cache-first (nama berubah tiap build).
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const res = await fetch(req);
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      })
    );
    return;
  }

  // Navigasi halaman aplikasi: network-first, fallback cache shell.
  if (req.mode === "navigate") {
    if (!isAppRoute(url.pathname)) return; // tautan publik: jaringan saja
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        try {
          const res = await fetch(req);
          if (res && res.ok) cache.put(url.pathname, res.clone());
          return res;
        } catch (err) {
          const cached = (await cache.match(url.pathname)) || (await cache.match("/"));
          if (cached) return cached;
          throw err;
        }
      })()
    );
    return;
  }

  // Aset publik lain (ikon, manifest): stale-while-revalidate.
  if (url.pathname === "/icon.svg" || url.pathname === "/manifest.webmanifest") {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        const network = fetch(req).then((res) => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        }).catch(() => cached);
        return cached || network;
      })
    );
  }
});
`;

export function GET() {
  return new Response(SW_SOURCE, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "Service-Worker-Allowed": "/",
    },
  });
}
