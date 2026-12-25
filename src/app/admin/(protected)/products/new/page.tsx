import { requireOwner } from "@/lib/admin/auth"
import { getPackCandidates } from "@/lib/admin/products"
import { getBrands, getCategories } from "@/lib/supabase/queries"
import { ProductForm } from "@/components/admin/products/ProductForm"

export const metadata = { title: "Ajouter un produit - Bulkup Admin" }

export default async function NewProductPage() {
  const { supabase } = await requireOwner()
  const [categories, brands, candidates] = await Promise.all([
    getCategories(supabase),
    getBrands(supabase),
    getPackCandidates(supabase),
  ])

  return <ProductForm id={null} initial={null} categories={categories} brands={brands} candidates={candidates} />
}
