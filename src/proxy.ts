import { NextResponse, type NextRequest } from "next/server";
import {
  protectedLocalePath,
  refreshSupabaseSession,
} from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest): Promise<NextResponse> {
  try {
    const { response, user } = await refreshSupabaseSession(request);
    const { locale, isProtected } = protectedLocalePath(
      request.nextUrl.pathname,
    );

    if (isProtected && !user) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = `/${locale}/login`;
      loginUrl.searchParams.set(
        "returnTo",
        `${request.nextUrl.pathname}${request.nextUrl.search}`,
      );
      return NextResponse.redirect(loginUrl);
    }

    return response;
  } catch (error: unknown) {
    console.error("Session proxy failed.", error);
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/en/login";
    return NextResponse.redirect(loginUrl);
  }
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
