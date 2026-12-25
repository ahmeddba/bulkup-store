import type { NextRequest } from "next/server"
import { updateAdminSession } from "@/lib/supabase/proxy"

export async function proxy(request: NextRequest) {
  return updateAdminSession(request)
}

// The public shop does not need a session, so it never pays for this check.
export const config = {
  matcher: ["/admin", "/admin/:path*"],
}
