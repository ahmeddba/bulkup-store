"use client"

import { useActionState } from "react"
import { signIn, type SignInState } from "@/app/admin/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const initialState: SignInState = { error: null, email: "" }

export function SignInForm() {
  const [state, action, pending] = useActionState(signIn, initialState)

  return (
    <form action={action} className="mt-6 space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">E-mail</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          defaultValue={state.email}
          required
          className="h-11"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Mot de passe</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="h-11"
        />
      </div>
      {state.error && (
        <p role="alert" className="text-sm font-semibold text-red-400">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="h-11 w-full font-bold text-black">
        {pending ? "Connexion…" : "Se connecter"}
      </Button>
    </form>
  )
}
