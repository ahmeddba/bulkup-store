import "server-only"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"

/**
 * Client with the secret key, which bypasses the database access rules.
 * Only for saving checkouts from API routes. Never import it in a component.
 */
export function supabaseService(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const secretKey = process.env.SUPABASE_SECRET_KEY

  if (!url || !secretKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY")
  }

  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
