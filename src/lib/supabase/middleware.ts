import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database.generated";
import { getPublicSupabaseConfig } from "./env";

const PROTECTED_SEGMENTS = new Set([
  "home",
  "kameti",
  "loans",
  "more",
  "people",
]);

interface SessionRefreshResult {
  response: NextResponse;
  user: User | null;
}

export async function refreshSupabaseSession(
  request: NextRequest,
): Promise<SessionRefreshResult> {
  const response = NextResponse.next({ request });

  try {
    const { url, anonKey } = getPublicSupabaseConfig();
    const supabase = createServerClient<Database>(url, anonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            response.cookies.set(name, value, options);
          });
        },
      },
    });

    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error) {
      console.error("Supabase session refresh failed.", error);
      return { response, user: null };
    }

    return { response, user };
  } catch (error: unknown) {
    console.error("Authentication middleware is unavailable.", error);
    return { response, user: null };
  }
}

export function protectedLocalePath(
  pathname: string,
): { locale: "en" | "ur"; isProtected: boolean } {
  const segments = pathname.split("/").filter(Boolean);
  const locale = segments[0] === "ur" ? "ur" : "en";
  const featureSegment = segments[1];

  return {
    locale,
    isProtected: Boolean(
      featureSegment && PROTECTED_SEGMENTS.has(featureSegment),
    ),
  };
}
