import { redirect } from "next/navigation";

/** Rute lama: katalog kini satu halaman Produk & Jasa, tab Produk. */
export default function ProdukPage() {
  redirect("/produk-jasa?tab=produk");
}
