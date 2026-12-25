import "server-only"
import { cache } from "react"
import { redirect } from "next/navigation"
import type { SupabaseClient } from "@supabase/supabase-js"
import { supabaseServer } from "@/lib/supabase/server"
import { ADMIN_LOGIN_PATH } from "@/lib/supabase/proxy"

export type Owner = {
  /** Client that acts as the signed-in owner; database rules still apply. */
  supabase: SupabaseClient
  userId: string
  email: string | null
}

/**
 * The signed-in owner, or null for signed-out and non-owner visitors.
 * Use it in route handlers that should answer 401/403 instead of redirecting.
 */
export const getOwner = cache(async (): Promise<Owner | null> => {
  const supabase = await supabaseServer()

  const { data } = await supabase.auth.getClaims()
  if (!data?.claims) return null

  const { data: isOwner, error } = await supabase.rpc("is_owner")
  if (error) {
    console.error("Owner check failed:", error.message)
    return null
  }
  if (isOwner !== true) return null

  return {
    supabase,
    userId: data.claims.sub,
    email: data.claims.email ?? null,
  }
})

/**
 * Returns the owner or redirects to the sign-in page. Call it in every admin
 * page and first in every admin server action: a layout alone does not protect
 * them, because it is not re-run on each navigation or action.
 */
export async function requireOwner(): Promise<Owner> {
  const owner = await getOwner()
  if (!owner) redirect(ADMIN_LOGIN_PATH)
  return owner
}
