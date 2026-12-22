import { CatalogPage, type CatalogTab } from "../../components/CatalogPage";

/** Katalog Produk & Jasa satu halaman; tab awal dari ?tab=produk|jasa. */
export default function ProdukJasaPage({
  searchParams,
}: {
  searchParams?: { tab?: string };
}) {
  const tab: CatalogTab =
    searchParams?.tab === "produk" || searchParams?.tab === "jasa"
      ? searchParams.tab
      : "semua";
  return <CatalogPage initialTab={tab} />;
}
