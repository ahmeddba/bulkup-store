"use client"

import { useActionState } from "react"
import { saveAdminNotes, type NotesState } from "@/app/admin/(protected)/orders/actions"
import { Button } from "@/components/ui/button"

const initialState: NotesState = { message: null, failed: false }

export function NotesForm({ orderId, notes }: { orderId: string; notes: string }) {
  const [state, action, pending] = useActionState(saveAdminNotes.bind(null, orderId), initialState)

  return (
    <form action={action} className="space-y-3">
      <label htmlFor="notes" className="font-bold text-white">
        Notes internes
      </label>
      <textarea
        id="notes"
        name="notes"
        key={notes}
        defaultValue={notes}
        maxLength={2000}
        rows={4}
        placeholder="Visibles uniquement par vous"
        className="mt-2 w-full rounded-md border border-input bg-[#181711] p-3 text-sm text-white placeholder:text-white/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
      />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending} className="text-black">
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
        {state.message && (
          <p role="status" className={state.failed ? "text-sm text-red-400" : "text-sm text-green-400"}>
            {state.message}
          </p>
        )}
      </div>
    </form>
  )
}
