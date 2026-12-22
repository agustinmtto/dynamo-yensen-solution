import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
export async function proxy(request: NextRequest) {
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_PUBLISHABLE_KEY;
  let response = NextResponse.next({ request });
  if (url && key) {
    const client = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookies, headers) => {
          for (const { name, value } of cookies)
            request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookies)
            response.cookies.set(name, value, {
              ...options,
              httpOnly: true,
              sameSite: "lax",
            });
          for (const [k, v] of Object.entries(headers))
            response.headers.set(k, v);
        },
      },
    });
    await client.auth.getUser();
  }
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = {
  matcher: [
    "/api/panel/:path*",
    "/personas/:path*",
    "/stock/:path*",
    "/caja/:path*",
    "/comercio/:path*",
    "/informes/:path*",
    "/publicaciones/:path*",
  ],
};
