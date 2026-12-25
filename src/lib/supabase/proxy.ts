import { NextResponse, type NextRequest } from "next/server"
import { createServerClient } from "@supabase/ssr"

export const ADMIN_LOGIN_PATH = "/admin/login"

/**
 * Refreshes the Supabase session cookie and turns signed-out visitors away from
 * /admin. This is only the first gate: pages also call requireOwner(), and the
 * database rules decide what the session can read or write.
 */
export async function updateAdminSession(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    }
  )

  // Verifies the token, unlike getSession(), which trusts the cookie as is.
  const { data } = await supabase.auth.getClaims()

  if (!data?.claims && request.nextUrl.pathname !== ADMIN_LOGIN_PATH) {
    const redirect = NextResponse.redirect(new URL(ADMIN_LOGIN_PATH, request.url))
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie))
    response = redirect
  }

  // A shared cache must never store an admin page or a refreshed session cookie.
  response.headers.set("Cache-Control", "private, no-store")
  return response
}
