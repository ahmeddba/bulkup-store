import { notFound } from "next/navigation"
import { requireOwner } from "@/lib/admin/auth"
import { getAdminProduct, getPackCandidates, toProductInput } from "@/lib/admin/products"
import { getBrands, getCategories, getPackItems } from "@/lib/supabase/queries"
import { ProductForm } from "@/components/admin/products/ProductForm"

export const metadata = { title: "Modifier un produit - Bulkup Admin" }

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { supabase } = await requireOwner()
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()

  const product = await getAdminProduct(supabase, id)
  if (!product) notFound()

  const [categories, brands, candidates, packItems] = await Promise.all([
    getCategories(supabase),
    getBrands(supabase),
    getPackCandidates(supabase),
    product.product_type === "pack" ? getPackItems(supabase, id) : [],
  ])
  const initial = toProductInput(
    product,
    packItems.map((i) => ({
      productId: i.product_id,
      sizeLabel: i.product_sizes?.label ?? null,
      quantity: i.quantity,
    }))
  )

  return (
    <ProductForm
      key={id}
      id={id}
      initial={initial}
      categories={categories}
      brands={brands}
      candidates={candidates}
    />
  )
}
