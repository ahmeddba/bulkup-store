import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import { formatTND } from "@/lib/utils"
import type { ShapedProduct } from "@/lib/product-shape"

export function ProductCard({ product }: { product: ShapedProduct }) {
  const image = product.images[0]?.url ?? "/logo.png"
  const hot = product.isBestSeller
  const isPack = product.productType === 'pack'

  const defaultVariant = product.variants[0]
  
  // For packs, use retailTotal as the crossed-out price
  // For standard products, use originalPrice
  const hasDiscount = isPack 
    ? product.retailTotal > product.defaultPrice
    : product.originalPrice > product.defaultPrice

  const crossedOutPrice = isPack ? product.retailTotal : product.originalPrice

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-xl border border-white/5 bg-[#141414] transition-all duration-300 hover:border-primary/50 hover:shadow-[0_0_15px_rgba(0,0,0,0.5)]">
      <Link href={`/product/${product.slug}`} className="relative aspect-[4/5] w-full overflow-hidden bg-[#1a1a1a]">
        <div className="absolute left-3 top-3 z-10 flex flex-col items-start gap-1">
          {hot ? (
            <Badge className="rounded-sm bg-red-600 text-[10px] font-extrabold uppercase tracking-wide text-white">
              Tendance
            </Badge>
          ) : null}
          {isPack && !hot ? (
            <Badge className="rounded-sm bg-purple-600 text-[10px] font-extrabold uppercase tracking-wide text-white">
              Pack
            </Badge>
          ) : null}
          {product.isPromotion ? (
            <Badge className="rounded-sm bg-primary text-[10px] font-extrabold uppercase tracking-wide text-black">
              Promo
            </Badge>
          ) : null}
        </div>

        {/* Discount Badge */}
        {hasDiscount && (isPack || product.discountPercent > 0) ? (
          <div className="absolute right-3 top-3 z-10">
            <Badge className="rounded-sm bg-green-600 text-[10px] font-extrabold uppercase tracking-wide text-white">
              {isPack 
                ? `-${Math.round(((product.retailTotal - product.defaultPrice) / product.retailTotal) * 100)}%`
                : `-${product.discountPercent}%`
              }
            </Badge>
          </div>
        ) : null}

        <div
          className="absolute inset-0 bg-cover bg-center transition-transform duration-500 group-hover:scale-110"
          style={{ backgroundImage: `url('${image}')` }}
        />
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <Link href={`/product/${product.slug}`}>
          <div className="line-clamp-2 text-base font-extrabold leading-tight text-white transition-colors group-hover:text-primary">
            {product.name}
          </div>
        </Link>
        <div className="mt-1 text-xs text-white/40">
          {isPack 
            ? `${product.packItems.length} produit${product.packItems.length !== 1 ? 's' : ''}`
            : (defaultVariant?.size ?? product.sku)
          }
        </div>

        <div className="mt-auto pt-3">
          <div className="flex flex-col gap-1">
            <div className="text-lg font-black text-primary">
              {formatTND(product.defaultPrice)}
            </div>
            {hasDiscount ? (
              <div className="text-xs font-semibold text-white/40 line-through">
                {formatTND(crossedOutPrice)}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
