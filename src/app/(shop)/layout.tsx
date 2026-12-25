import { UnsavedOrderSync } from "@/components/checkout/UnsavedOrderSync"
import { Header } from "@/components/header/Header"
import { PromoBanner } from "@/components/header/PromoBanner"
import { StoreLocationMap } from "@/components/home/StoreLocationMap"
import { StickyCartBar } from "@/components/home/StickyCartBar"

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PromoBanner />
      <Header />
      <main className="min-h-[calc(100vh-64px)]">{children}</main>
      <StickyCartBar currency="TND" />
      <UnsavedOrderSync />
      <footer className="mt-10 border-t border-border bg-[#13120d] py-10">
        <div className="container">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            {/* Info Section */}
            <div>
              <h3 className="text-lg font-black text-white">Bulkup Store</h3>
              <p className="mt-2 text-sm text-white/55">
                Suppléments premium de haute qualité pour athlètes.
              </p>

              {/* Working Hours */}
              <div className="mt-4 flex flex-wrap items-center gap-4 text-sm font-semibold text-white/55">
                <span className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-green-500" /> Ouvert Lun-Sam: 9h - 21h
                </span>
                <span className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-red-500" /> Dim: Fermé
                </span>
              </div>

              <p className="mt-4 text-sm text-white/55">
                © 2025 Bulkup Store. Plus fort chaque jour.
              </p>
            </div>

            {/* Map Section */}
            <div>
              <h3 className="mb-4 text-lg font-black text-white">Notre Magasin</h3>
              <StoreLocationMap />
            </div>
          </div>
        </div>
      </footer>
    </>
  )
}
