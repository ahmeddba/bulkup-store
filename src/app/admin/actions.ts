"use server"

import { redirect } from "next/navigation"
import { supabaseServer } from "@/lib/supabase/server"

export type SignInState = { error: string | null; email: string }

export async function signIn(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim()
  const password = String(formData.get("password") ?? "")
  if (!email || !password) {
    return { error: "Saisissez votre e-mail et votre mot de passe.", email }
  }

  const supabase = await supabaseServer()
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    if (error.code === "invalid_credentials") {
      return { error: "E-mail ou mot de passe incorrect.", email }
    }
    console.error("Admin sign-in failed:", error.message)
    return { error: "Connexion impossible pour le moment. Réessayez dans quelques minutes.", email }
  }

  const { data: isOwner, error: ownerError } = await supabase.rpc("is_owner")
  if (ownerError || isOwner !== true) {
    if (ownerError) console.error("Owner check failed:", ownerError.message)
    await supabase.auth.signOut({ scope: "local" })
    return { error: "Ce compte n'a pas accès à l'administration.", email }
  }

  redirect("/admin")
}

export async function signOut() {
  const supabase = await supabaseServer()
  await supabase.auth.signOut({ scope: "local" })
  redirect("/admin/login")
}
