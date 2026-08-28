import { headers } from "next/headers";
import { createServerSupabase } from "@/lib/supabase/server";

export interface RateLimitActorContext {
  actorId: string;
  ip: string | undefined;
}

/** Resolve actor + client IP for rate-limit keys (never trust client-supplied ids). */
export async function resolveRateLimitActor(): Promise<RateLimitActorContext> {
  let actorId = "anonymous";
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user?.id) {
      actorId = user.id;
    }
  } catch {
    // Fall through to anonymous + IP fallback.
  }

  let ip: string | undefined;
  try {
    const hdrs = await headers();
    const forwarded = hdrs.get("x-forwarded-for");
    ip =
      forwarded?.split(",")[0]?.trim() ||
      hdrs.get("x-real-ip")?.trim() ||
      undefined;
  } catch {
    ip = undefined;
  }

  return { actorId, ip };
}
