import { redirect } from "next/navigation"
import { getOwner } from "@/lib/admin/auth"
import { SignInForm } from "@/components/admin/SignInForm"

export default async function AdminLoginPage() {
  if (await getOwner()) redirect("/admin")

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-xl border border-border bg-[#23221b] p-6">
        <h1 className="text-xl font-extrabold text-white">Administration</h1>
        <p className="mt-1 text-sm text-white/60">Réservé au propriétaire de Bulkup Store.</p>
        <SignInForm />
      </div>
    </main>
  )
}
