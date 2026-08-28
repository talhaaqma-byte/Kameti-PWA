import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "@/types/database.generated";
import { getPublicSupabaseConfig } from "./env";

export async function createServerSupabase(): Promise<
  SupabaseClient<Database>
> {
  try {
    const cookieStore = await cookies();
    const { url, anonKey } = getPublicSupabaseConfig();

    return createServerClient<Database>(url, anonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch (error: unknown) {
            console.debug(
              "Supabase session cookies will be refreshed by middleware.",
              error,
            );
          }
        },
      },
    });
  } catch (error: unknown) {
    console.error("Failed to create the server Supabase client.", error);
    throw new Error("Authentication service is unavailable.");
  }
}
