import { redirect } from "next/navigation";

/** Rute lama: katalog kini satu halaman Produk & Jasa, tab Jasa. */
export default function JasaPage() {
  redirect("/produk-jasa?tab=jasa");
}
