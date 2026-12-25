"use client"

import { useMemo, useState } from "react"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { MapPin, Phone, User, Crosshair } from "lucide-react"
import { readCart } from "@/lib/cart"
import { checkoutSession, markCheckoutSubmitted } from "@/lib/checkout/session"
import { keepUnsavedOrder } from "@/lib/checkout/unsaved-order"
import { useCheckoutDraft } from "@/components/checkout/useCheckoutDraft"

export function CheckoutForm({ currency = "USD" }: { currency?: string }) {
  const [fullName, setFullName] = useState("")
  const [phone, setPhone] = useState("")
  const [address, setAddress] = useState("")
  const [sent, setSent] = useState<{ url: string; orderNumber: number | null } | null>(null)
  const [busy, setBusy] = useState(false)
  const [gpsLoading, setGpsLoading] = useState(false)
  const [gpsError, setGpsError] = useState<string>("")

  const draft = useCheckoutDraft({ fullName, whatsappNumber: phone, address }, currency)

  const canSubmit = useMemo(() => {
    const items = readCart().items
    return items.length > 0 && fullName.trim() && phone.trim() && address.trim()
  }, [address, fullName, phone])

  const captureGPS = async () => {
    if (!navigator.geolocation) {
      setGpsError("GPS non disponible sur cet appareil")
      return
    }
    
    setGpsLoading(true)
    setGpsError("")
    
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6)
        const lng = pos.coords.longitude.toFixed(6)
        
        // Create Google Maps link
        const mapsLink = `https://www.google.com/maps?q=${lat},${lng}`
        setAddress((prev) => {
          // If address is empty, just set the maps link
          if (!prev.trim()) return mapsLink
          // If there's already a maps link, replace it
          if (prev.includes("google.com/maps")) {
            return prev.replace(/https:\/\/www\.google\.com\/maps\?q=[-\d.]+,[-\d.]+/, mapsLink)
          }
          // Otherwise append to existing address
          return `${prev} | ${mapsLink}`
        })
        
        setGpsLoading(false)
        setGpsError("")
      },
      (error) => {
        setGpsLoading(false)
        if (error.code === error.PERMISSION_DENIED) {
          setGpsError("Permission GPS refusée")
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          setGpsError("Position GPS indisponible")
        } else if (error.code === error.TIMEOUT) {
          setGpsError("Délai d'attente GPS dépassé")
        } else {
          setGpsError("Erreur GPS")
        }

      },
      { enableHighAccuracy: true, timeout: 8000 }
    )
  }

  const submit = async () => {
    setBusy(true)
    draft.pause()
    try {
      const items = readCart().items
      const payload = {
        fullName,
        whatsappNumber: phone,
        address,
      }
      const { token } = checkoutSession(items, payload)
      
      const body = JSON.stringify({ token, items, payload, currency })
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body
      })
      
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Erreur lors de la validation de la commande')
      }
      
      const data = await response.json()
      if (data.url) {
        markCheckoutSubmitted(data.token ?? token, items, payload)
        if (data.orderNumber === null) keepUnsavedOrder(body)
        setSent({ url: data.url, orderNumber: data.orderNumber })
        window.open(data.url, "_blank", "noopener,noreferrer")
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Erreur inconnue"
      alert("Erreur: " + msg)
    } finally {
      draft.resume()
      setBusy(false)
    }
  }

  return (
    <Card className="rounded-xl border-border bg-[#23221b] p-6 shadow-xl shadow-black/40 lg:p-8">
      <div>
        <div className="text-xl font-extrabold text-white">Où livrer ?</div>
        <div className="mt-1 text-sm font-semibold text-white/55">Nous organiserons la livraison via WhatsApp.</div>
        <p className="mt-3 text-xs leading-relaxed text-white/55">
          Vos coordonnées et votre panier sont enregistrés pendant la saisie, même si vous n&apos;envoyez pas la
          commande. Nous les utilisons pour traiter votre commande et vous recontacter à son sujet.
        </p>
      </div>

      <div className="mt-6 space-y-5">
        <div className="space-y-2">
          <Label className="ml-1 text-xs font-extrabold uppercase tracking-wider text-white/55">Nom Complet</Label>
          <div className="relative">
            <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
            <Input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="ex. Marie Dubois"
              className="h-12 bg-[#181711] pl-10 text-white placeholder:text-white/30 focus-visible:ring-primary"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label className="ml-1 text-xs font-extrabold uppercase tracking-wider text-white/55">Numéro WhatsApp</Label>
          <div className="relative">
            <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+33 6 12 34 56 78"
              className="h-12 bg-[#181711] pl-10 text-white placeholder:text-white/30 focus-visible:ring-primary"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label className="ml-1 text-xs font-extrabold uppercase tracking-wider text-white/55">Adresse de Livraison</Label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Rue, Ville, Code Postal"
                className="h-12 bg-[#181711] pl-10 text-white placeholder:text-white/30 focus-visible:ring-primary"
              />
            </div>
            <Button
              type="button"
              onClick={captureGPS}
              disabled={gpsLoading}
              variant="outline"
              className="h-12 w-12 border-border bg-[#181711] text-primary hover:border-primary hover:bg-primary/10 disabled:opacity-50"
              aria-label="Utiliser mon GPS"
              title="Utiliser mon GPS"
            >
              {gpsLoading ? (
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              ) : (
                <Crosshair className="h-5 w-5" />
              )}
            </Button>
          </div>
          
          {/* GPS Feedback Messages */}
          {gpsLoading === false && !gpsError && address.includes('google.com/maps') && (
            <div className="ml-1 flex items-center gap-1 text-xs font-semibold text-green-400">
              <span>✓</span>
              <span>Position GPS capturée avec succès</span>
            </div>
          )}
          {gpsError && (
            <div className="ml-1 flex items-center gap-1 text-xs font-semibold text-red-400">
              <span>✗</span>
              <span>{gpsError}</span>
            </div>
          )}
          {!address.includes('google.com/maps') && !gpsError && (
            <div className="ml-1 text-xs italic text-white/45">* Nous confirmerons l&apos;emplacement exact par chat.</div>
          )}
        </div>

        <div className="my-2 h-px bg-border" />

        <div className="flex items-center gap-2 rounded-lg border border-primary/10 bg-primary/5 p-3 text-white/60">
          <span className="text-primary">✓</span>
          <span className="text-xs font-semibold">Aucun paiement requis maintenant. Paiement à la livraison.</span>
        </div>

        <Button
          type="button"
          onClick={submit}
          disabled={!canSubmit || busy}
          className="h-14 w-full rounded-xl bg-primary text-lg font-black text-black shadow-glow-yellow hover:bg-[#ffe033] press"
        >
          Envoyer la Commande via WhatsApp
        </Button>

        {/* Some browsers block the new WhatsApp tab, so always offer a link. */}
        {sent && (
          <div role="status" className="rounded-lg border border-primary/30 bg-primary/5 p-4 text-sm text-white">
            <p className="font-bold">
              {sent.orderNumber !== null ? `Commande n° ${sent.orderNumber} enregistrée.` : "Votre commande est prête."}
            </p>
            <p className="mt-1 text-white/70">
              Si WhatsApp ne s&apos;est pas ouvert,{" "}
              <a
                href={sent.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-primary underline underline-offset-4"
              >
                ouvrez-le ici
              </a>{" "}
              et envoyez-nous le message.
            </p>
          </div>
        )}
      </div>
    </Card>
  )
}
