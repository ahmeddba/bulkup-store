import { requireOwner } from "@/lib/admin/auth"
import { signOut } from "@/app/admin/actions"
import { AdminNav } from "@/components/admin/AdminNav"
import { Button } from "@/components/ui/button"

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { email } = await requireOwner()

  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-[#13120d]">
        <div className="container flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-black text-white">Bulkup Admin</span>
            <AdminNav />
          </div>
          <form action={signOut} className="flex items-center gap-3">
            <span className="text-sm text-white/60">{email}</span>
            <Button type="submit" variant="outline" size="sm">
              Se déconnecter
            </Button>
          </form>
        </div>
      </header>
      <main className="container py-8">{children}</main>
    </div>
  )
}
