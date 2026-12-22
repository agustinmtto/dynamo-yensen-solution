import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "./database.types";

export async function sessionClient(write = false) {
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  const jar = await cookies();
  return createServerClient<Database, "api">(url, key, {
    db: { schema: "api" },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (changes) => {
        if (write)
          for (const { name, value, options } of changes)
            jar.set(name, value, {
              ...options,
              httpOnly: true,
              sameSite: "lax",
            });
      },
    },
  });
}
