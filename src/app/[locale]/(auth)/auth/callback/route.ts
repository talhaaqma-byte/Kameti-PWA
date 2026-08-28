import { NextResponse, type NextRequest } from "next/server";
import { isSupportedLocale } from "@/config/locales";
import { createServerSupabase } from "@/lib/supabase/server";

interface AuthCallbackContext {
  params: Promise<{ locale: string }>;
}

export async function GET(
  request: NextRequest,
  context: AuthCallbackContext,
): Promise<NextResponse> {
  try {
    const { locale: requestedLocale } = await context.params;
    const locale = isSupportedLocale(requestedLocale)
      ? requestedLocale
      : "en";
    const code = request.nextUrl.searchParams.get("code");
    const invitation = request.nextUrl.searchParams.get("invitation");

    if (!code) {
      return NextResponse.redirect(
        new URL(`/${locale}/login?error=invalid_link`, request.url),
      );
    }

    const supabase = await createServerSupabase();
    const { error: exchangeError } =
      await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) {
      console.error("Authentication callback exchange failed.", {
        code: exchangeError.code,
      });
      return NextResponse.redirect(
        new URL(`/${locale}/login?error=invalid_link`, request.url),
      );
    }

    if (invitation) {
      const { error: invitationError } = await supabase.rpc(
        "rpc_accept_invitation",
        { p_token: invitation },
      );
      if (invitationError) {
        console.error("Invitation acceptance failed.", {
          code: invitationError.code,
        });
        return NextResponse.redirect(
          new URL(`/${locale}/login?error=invalid_invitation`, request.url),
        );
      }
    }

    return NextResponse.redirect(new URL(`/${locale}/home`, request.url));
  } catch (error: unknown) {
    console.error("Authentication callback failed.", error);
    return NextResponse.redirect(
      new URL("/en/login?error=callback_failed", request.url),
    );
  }
}
