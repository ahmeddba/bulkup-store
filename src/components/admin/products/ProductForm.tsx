"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react"
import { saveProduct } from "@/app/admin/(protected)/products/actions"
import {
  sellingPrice,
  slugify,
  validateProduct,
  type PackCandidate,
  type ProductInput,
} from "@/lib/admin/products"
import type { BrandRow, CategoryRow } from "@/lib/supabase/queries"
import { cn, discountPercent, formatTND } from "@/lib/utils"
import { ImageManager } from "./ImageManager"

const field =
  "w-full rounded-lg border border-white/10 bg-[#1a1a1a] px-4 py-2.5 text-sm font-semibold text-white placeholder:text-white/40 focus:border-primary focus:outline-none"
const smallButton =
  "inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm font-extrabold text-white hover:bg-white/10"
const iconButton = "p-2 text-white/60 hover:text-white disabled:opacity-30"

const NEW_BRAND = "new"

const EMPTY: ProductInput = {
  productType: "standard",
  name: "",
  slug: "",
  description: "",
  sku: "",
  categoryId: "",
  brandId: null,
  newBrandName: "",
  price: null,
  originalPrice: null,
  sizes: [],
  flavors: [],
  benefits: [],
  dosage: "",
  images: [],
  packItems: [],
  inStock: true,
  isHidden: false,
  isBestSeller: false,
  isPromotion: false,
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-white/10 bg-[#141414] p-5">
      <h2 className="text-sm font-extrabold uppercase tracking-widest text-primary">{title}</h2>
      {hint ? <p className="mt-1 text-xs font-semibold text-white/50">{hint}</p> : null}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-extrabold text-white">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs font-semibold text-white/50">{hint}</span> : null}
    </label>
  )
}

function PriceInput({
  value,
  onChange,
  label,
}: {
  value: number | null
  onChange: (value: number | null) => void
  label?: string
}) {
  return (
    <div className="relative">
      <input
        type="number"
        inputMode="numeric"
        min="0"
        step="1"
        aria-label={label}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        className={cn(field, "pr-12")}
      />
      <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-extrabold text-white/50">
        DT
      </span>
    </div>
  )
}

/** Editable list of short texts, used for flavors and benefits. */
function TextList({
  values,
  onChange,
  itemName,
  article,
  placeholder,
}: {
  values: string[]
  onChange: (values: string[]) => void
  itemName: string
  article: string
  placeholder: string
}) {
  return (
    <div className="space-y-2">
      {values.map((value, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            aria-label={`${itemName} ${i + 1}`}
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(values.map((v, j) => (j === i ? e.target.value : v)))}
            className={field}
          />
          <button
            type="button"
            className={iconButton}
            aria-label={`Retirer ${itemName} ${i + 1}`}
            onClick={() => onChange(values.filter((_, j) => j !== i))}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
      <button type="button" className={smallButton} onClick={() => onChange([...values, ""])}>
        <Plus className="h-4 w-4" /> Ajouter {article} {itemName}
      </button>
    </div>
  )
}

export function ProductForm({
  id,
  initial,
  categories,
  brands,
  candidates,
}: {
  id: string | null
  initial: ProductInput | null
  categories: CategoryRow[]
  brands: BrandRow[]
  candidates: PackCandidate[]
}) {
  const router = useRouter()
  const [form, setForm] = useState<ProductInput>(initial ?? EMPTY)
  const [addingBrand, setAddingBrand] = useState(false)
  // The web address follows the name until the owner edits it. It never
  // changes by itself on an existing product, because links would break.
  const [slugTouched, setSlugTouched] = useState(id !== null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState("")
  const [pending, startTransition] = useTransition()

  const set = <K extends keyof ProductInput>(key: K, value: ProductInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const isPack = form.productType === "pack"
  const price = sellingPrice(form)
  const discount = discountPercent(price, form.originalPrice)

  const setSize = (index: number, change: Partial<ProductInput["sizes"][number]>) =>
    set(
      "sizes",
      form.sizes.map((s, i) => (i === index ? { ...s, ...change } : s))
    )
  const moveSize = (index: number, by: number) => {
    const next = [...form.sizes]
    const [item] = next.splice(index, 1)
    next.splice(index + by, 0, item)
    set("sizes", next)
  }
  const setItem = (index: number, change: Partial<ProductInput["packItems"][number]>) =>
    set(
      "packItems",
      form.packItems.map((s, i) => (i === index ? { ...s, ...change } : s))
    )

  const separateTotal = form.packItems.reduce((sum, item) => {
    const product = candidates.find((c) => c.id === item.productId)
    const size = product?.sizes.find((s) => s.label === item.sizeLabel)
    return sum + (size?.price ?? product?.price ?? 0) * (item.quantity || 0)
  }, 0)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const problem = validateProduct(form)
    if (problem) {
      setError(problem)
      return
    }
    setError("")
    startTransition(async () => {
      const result = await saveProduct(id, form)
      if (result.ok) router.push("/admin/products")
      else setError(result.error)
    })
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-5xl" noValidate>
      <Link href="/admin/products" className="text-sm font-semibold text-white/55 hover:text-primary">
        ← Produits
      </Link>
      <h1 className="mb-6 mt-2 text-2xl font-black text-white">{id ? initial?.name : "Ajouter un produit"}</h1>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Section title="Informations">
            {id === null ? (
              <Field label="Type">
                <select
                  value={form.productType}
                  onChange={(e) => set("productType", e.target.value as ProductInput["productType"])}
                  className={field}
                >
                  <option value="standard">Produit simple</option>
                  <option value="pack">Pack de plusieurs produits</option>
                </select>
              </Field>
            ) : null}
            <Field label="Nom">
              <input
                value={form.name}
                onChange={(e) => {
                  const name = e.target.value
                  setForm((f) => ({ ...f, name, slug: slugTouched ? f.slug : slugify(name) }))
                }}
                className={field}
              />
            </Field>
            <Field
              label="Adresse web"
              hint={
                id
                  ? "Si vous la changez, les liens déjà partagés ne marcheront plus."
                  : `La page du produit sera /product/${form.slug || "..."}`
              }
            >
              <input
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true)
                  set("slug", e.target.value.toLowerCase().replace(/\s+/g, "-"))
                }}
                className={field}
              />
            </Field>
            <Field label="Description">
              <textarea
                rows={5}
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                className={field}
              />
            </Field>
          </Section>

          <Section title="Images" hint="JPG, PNG, WebP ou AVIF, 5 Mo maximum. La première est l'image principale.">
            <ImageManager
              images={form.images}
              onChange={(update) => setForm((f) => ({ ...f, images: update(f.images) }))}
              onBusyChange={setUploading}
            />
          </Section>

          {isPack ? (
            <Section title="Produits du pack">
              {form.packItems.map((item, i) => {
                const product = candidates.find((c) => c.id === item.productId)
                return (
                  <div key={i} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_140px_80px_auto]">
                    <select
                      aria-label={`Produit ${i + 1}`}
                      value={item.productId}
                      onChange={(e) => {
                        const next = candidates.find((c) => c.id === e.target.value)
                        setItem(i, { productId: e.target.value, sizeLabel: next?.sizes[0]?.label ?? null })
                      }}
                      className={cn(field, "col-span-2 sm:col-span-1")}
                    >
                      <option value="">Choisir un produit</option>
                      {candidates.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={`Taille du produit ${i + 1}`}
                      value={item.sizeLabel ?? ""}
                      disabled={!product || (product.sizes.length === 0 && !item.sizeLabel)}
                      onChange={(e) => setItem(i, { sizeLabel: e.target.value || null })}
                      className={cn(field, "disabled:opacity-40")}
                    >
                      <option value="">{product?.sizes.length ? "Choisir une taille" : "Sans taille"}</option>
                      {item.sizeLabel && !product?.sizes.some((s) => s.label === item.sizeLabel) ? (
                        <option value={item.sizeLabel}>{item.sizeLabel}</option>
                      ) : null}
                      {product?.sizes.map((s) => (
                        <option key={s.label} value={s.label}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      aria-label={`Quantité du produit ${i + 1}`}
                      value={item.quantity || ""}
                      onChange={(e) => setItem(i, { quantity: Number(e.target.value) })}
                      className={field}
                    />
                    <button
                      type="button"
                      className={iconButton}
                      aria-label={`Retirer le produit ${i + 1}`}
                      onClick={() =>
                        set(
                          "packItems",
                          form.packItems.filter((_, j) => j !== i)
                        )
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )
              })}
              <button
                type="button"
                className={smallButton}
                onClick={() =>
                  set("packItems", [...form.packItems, { productId: "", sizeLabel: null, quantity: 1 }])
                }
              >
                <Plus className="h-4 w-4" /> Ajouter un produit au pack
              </button>
              <Field
                label="Prix du pack"
                hint={separateTotal > 0 ? `Achetés séparément : ${formatTND(separateTotal)}` : undefined}
              >
                <PriceInput value={form.price} onChange={(v) => set("price", v)} />
              </Field>
            </Section>
          ) : (
            <>
              <Section
                title="Tailles et prix"
                hint="Une ligne par taille. La première est celle affichée dans les listes de la boutique."
              >
                {form.sizes.map((size, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      aria-label={`Taille ${i + 1}`}
                      placeholder="1kg"
                      value={size.label}
                      onChange={(e) => setSize(i, { label: e.target.value })}
                      className={field}
                    />
                    <PriceInput
                      label={`Prix de la taille ${i + 1}`}
                      value={size.price || null}
                      onChange={(v) => setSize(i, { price: v ?? 0 })}
                    />
                    <div className="flex shrink-0">
                      <button
                        type="button"
                        className={iconButton}
                        disabled={i === 0}
                        aria-label={`Monter la taille ${i + 1}`}
                        onClick={() => moveSize(i, -1)}
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className={iconButton}
                        disabled={i === form.sizes.length - 1}
                        aria-label={`Descendre la taille ${i + 1}`}
                        onClick={() => moveSize(i, 1)}
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className={iconButton}
                        aria-label={`Retirer la taille ${i + 1}`}
                        onClick={() =>
                          set(
                            "sizes",
                            form.sizes.filter((_, j) => j !== i)
                          )
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  className={smallButton}
                  onClick={() => set("sizes", [...form.sizes, { label: "", price: 0, originalLabel: null }])}
                >
                  <Plus className="h-4 w-4" /> Ajouter une taille
                </button>
                {form.sizes.length === 0 ? (
                  <Field label="Prix" hint="Utilisé quand le produit n'a pas de tailles.">
                    <PriceInput value={form.price} onChange={(v) => set("price", v)} />
                  </Field>
                ) : null}
                <Field
                  label="Prix avant remise (facultatif)"
                  hint={
                    discount > 0
                      ? `La boutique affichera -${discount}% et barrera ce prix.`
                      : "Laissez vide s'il n'y a pas de remise."
                  }
                >
                  <PriceInput value={form.originalPrice} onChange={(v) => set("originalPrice", v)} />
                </Field>
              </Section>

              <Section title="Goûts">
                <TextList
                  itemName="goût"
                  article="un"
                  placeholder="Chocolat"
                  values={form.flavors}
                  onChange={(v) => set("flavors", v)}
                />
              </Section>
            </>
          )}

          <Section title="Bienfaits et dosage">
            <TextList
              itemName="bienfait"
              article="un"
              placeholder="Améliore la force"
              values={form.benefits}
              onChange={(v) => set("benefits", v)}
            />
            <Field label="Dosage">
              <textarea
                rows={2}
                value={form.dosage}
                onChange={(e) => set("dosage", e.target.value)}
                className={field}
              />
            </Field>
          </Section>
        </div>

        <div className="space-y-6 lg:sticky lg:top-6">
          <Section title="Dans la boutique">
            {(
              [
                ["inStock", "En stock"],
                ["isBestSeller", "Meilleure vente (page d'accueil)"],
                ["isPromotion", "Promotion"],
                ["isHidden", "Masqué de la boutique"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-3 text-sm font-semibold text-white">
                <input
                  type="checkbox"
                  checked={form[key]}
                  onChange={(e) => set(key, e.target.checked)}
                  className="h-4 w-4 accent-[#f2d00d]"
                />
                {label}
              </label>
            ))}
          </Section>

          <Section title="Classement">
            <Field label="Catégorie">
              <select
                value={form.categoryId}
                onChange={(e) => set("categoryId", e.target.value)}
                className={field}
              >
                <option value="">Choisir une catégorie</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            {!isPack ? (
              <>
                <Field label="Marque">
                  <select
                    value={addingBrand ? NEW_BRAND : (form.brandId ?? "")}
                    onChange={(e) => {
                      const adding = e.target.value === NEW_BRAND
                      setAddingBrand(adding)
                      setForm((f) => ({
                        ...f,
                        brandId: adding ? null : e.target.value || null,
                        newBrandName: "",
                      }))
                    }}
                    className={field}
                  >
                    <option value="">Sans marque</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                    <option value={NEW_BRAND}>+ Nouvelle marque</option>
                  </select>
                </Field>
                {addingBrand ? (
                  <Field label="Nom de la nouvelle marque">
                    <input
                      value={form.newBrandName}
                      onChange={(e) => set("newBrandName", e.target.value)}
                      className={field}
                    />
                  </Field>
                ) : null}
              </>
            ) : null}
            <Field label="SKU">
              <input value={form.sku} onChange={(e) => set("sku", e.target.value)} className={field} />
            </Field>
          </Section>

          {error ? (
            <p
              role="alert"
              className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-300"
            >
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pending || uploading}
            className="w-full rounded-lg bg-primary px-6 py-3 text-sm font-extrabold text-black hover:bg-[#d9ba0b] disabled:opacity-50"
          >
            {pending ? "Enregistrement..." : uploading ? "Envoi des images..." : id ? "Enregistrer" : "Ajouter le produit"}
          </button>
        </div>
      </div>
    </form>
  )
}
