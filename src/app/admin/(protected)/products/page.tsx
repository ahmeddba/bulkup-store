import Link from "next/link"
import { Plus } from "lucide-react"
import { requireOwner } from "@/lib/admin/auth"
import { getAdminProducts, toListItem } from "@/lib/admin/products"
import { getCategories } from "@/lib/supabase/queries"
import { ProductsTable } from "@/components/admin/products/ProductsTable"

export const metadata = { title: "Produits - Bulkup Admin" }

export default async function AdminProductsPage() {
  const { supabase } = await requireOwner()
  const [products, categories] = await Promise.all([getAdminProducts(supabase), getCategories(supabase)])

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-black text-white">Produits</h1>
        <Link
          href="/admin/products/new"
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-extrabold text-black hover:bg-[#d9ba0b]"
        >
          <Plus className="h-4 w-4" /> Ajouter un produit
        </Link>
      </div>
      <ProductsTable products={products.map(toListItem)} categories={categories} />
    </>
  )
}
