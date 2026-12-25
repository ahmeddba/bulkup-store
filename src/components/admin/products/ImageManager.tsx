"use client"

import { useState } from "react"
import Image from "next/image"
import { ArrowLeft, ArrowRight, ImagePlus, Trash2 } from "lucide-react"
import { buildImageUrl } from "@/lib/product-shape"
import { createSupabaseBrowser } from "@/lib/supabase/client"

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
}
const MAX_BYTES = 5 * 1024 * 1024

type Img = { path: string; alt: string }

/**
 * Uploads straight from the browser to the product-images storage with the
 * owner's own session, so the storage rules decide who may upload.
 */
export function ImageManager({
  images,
  onChange,
  onBusyChange,
}: {
  images: Img[]
  onChange: (update: (images: Img[]) => Img[]) => void
  onBusyChange: (busy: boolean) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function upload(files: File[]) {
    setBusy(true)
    onBusyChange(true)
    setError("")
    const problems: string[] = []
    const storage = createSupabaseBrowser().storage.from("product-images")
    for (const file of files) {
      const extension = EXTENSIONS[file.type]
      if (!extension) {
        problems.push(`${file.name} n'est pas une image JPG, PNG, WebP ou AVIF.`)
        continue
      }
      if (file.size > MAX_BYTES) {
        problems.push(`${file.name} dépasse 5 Mo.`)
        continue
      }
      const path = `products/${crypto.randomUUID()}.${extension}`
      const { error: uploadError } = await storage.upload(path, file, {
        contentType: file.type,
        cacheControl: "31536000",
      })
      if (uploadError) problems.push(`${file.name} n'a pas été envoyée : ${uploadError.message}`)
      else onChange((current) => [...current, { path, alt: "" }])
    }
    setError(problems.join(" "))
    setBusy(false)
    onBusyChange(false)
  }

  function move(index: number, by: number) {
    onChange((current) => {
      const next = [...current]
      const [item] = next.splice(index, 1)
      next.splice(index + by, 0, item)
      return next
    })
  }

  return (
    <div>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {images.map((img, i) => (
          <li key={img.path} className="rounded-lg border border-white/10 bg-[#1a1a1a] p-2">
            <Image
              src={buildImageUrl(img.path)}
              alt={img.alt}
              width={240}
              height={240}
              className="aspect-square w-full rounded-md object-cover"
            />
            <input
              aria-label={`Description de l'image ${i + 1}`}
              placeholder="Description (facultatif)"
              value={img.alt}
              onChange={(e) => {
                const alt = e.target.value
                onChange((current) => current.map((c) => (c.path === img.path ? { ...c, alt } : c)))
              }}
              className="mt-2 w-full rounded-md border border-white/10 bg-transparent px-2 py-1.5 text-xs text-white placeholder:text-white/40 focus:border-primary focus:outline-none"
            />
            <div className="mt-2 flex items-center justify-between text-white/60">
              <button
                type="button"
                className="p-1 hover:text-white disabled:opacity-30"
                disabled={i === 0}
                aria-label={`Avancer l'image ${i + 1}`}
                onClick={() => move(i, -1)}
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <span className="text-xs font-semibold">{i === 0 ? "Principale" : i + 1}</span>
              <button
                type="button"
                className="p-1 hover:text-white disabled:opacity-30"
                disabled={i === images.length - 1}
                aria-label={`Reculer l'image ${i + 1}`}
                onClick={() => move(i, 1)}
              >
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                className="p-1 hover:text-red-400"
                aria-label={`Retirer l'image ${i + 1}`}
                onClick={() => onChange((current) => current.filter((c) => c.path !== img.path))}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </li>
        ))}
        <li>
          <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-white/25 text-center text-xs font-semibold text-white/60 focus-within:border-primary hover:border-primary hover:text-white">
            <ImagePlus className="h-6 w-6" />
            {busy ? "Envoi..." : "Ajouter des images"}
            <input
              type="file"
              multiple
              accept={Object.keys(EXTENSIONS).join(",")}
              disabled={busy}
              className="sr-only"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? [])
                e.target.value = ""
                if (files.length > 0) void upload(files)
              }}
            />
          </label>
        </li>
      </ul>
      {error ? (
        <p role="alert" className="mt-3 text-sm font-semibold text-red-300">
          {error}
        </p>
      ) : null}
    </div>
  )
}
