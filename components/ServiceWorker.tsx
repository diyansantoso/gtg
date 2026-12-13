"use client";

import { useEffect } from "react";

/**
 * Daftarkan service worker dan periksa update setiap aplikasi
 * dibuka. Bila versi baru menunggu, aktifkan lalu muat ulang
 * sekali — cache lama sudah dihapus service worker saat aktivasi,
 * jadi update tidak meninggalkan tampilan basi.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    let reloaded = false;
    const hadController = Boolean(navigator.serviceWorker.controller);

    const onControllerChange = () => {
      // Muat ulang hanya untuk UPDATE (sudah ada controller lama),
      // bukan pemasangan pertama, dan hanya sekali.
      if (!hadController || reloaded) return;
      reloaded = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then(async (reg) => {
        // Periksa update sekarang (saat aplikasi dibuka).
        await reg.update().catch(() => undefined);
        const activateWaiting = () => {
          if (reg.waiting && navigator.serviceWorker.controller) {
            reg.waiting.postMessage({ type: "SKIP_WAITING" });
          }
        };
        activateWaiting();
        reg.addEventListener("updatefound", () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed") activateWaiting();
          });
        });
      })
      .catch(() => undefined);

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  return null;
}
