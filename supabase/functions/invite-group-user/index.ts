import { createClient } from "npm:@supabase/supabase-js@2.112.4";

interface InviteRequest {
  groupId: string;
  email: string;
  displayName: string;
  role: "admin" | "operator";
}

interface PendingInvitationResult {
  invitationId: string;
  expiresAt: string;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INVITATION_LIFETIME_MS = 24 * 60 * 60 * 1000;

function requiredEnv(name: string): string {
  const value = Deno.env.get(name)?.trim();
  if (!value) {
    throw new Error(`Missing server configuration: ${name}`);
  }
  return value;
}

function corsHeaders(origin: string, allowedOrigin: string): HeadersInit {
  return {
    "Access-Control-Allow-Headers": "authorization, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Origin": origin === allowedOrigin ? origin : "",
    "Content-Type": "application/json",
    Vary: "Origin",
  };
}

function jsonResponse(
  body: Readonly<Record<string, unknown>>,
  status: number,
  headers: HeadersInit,
): Response {
  return new Response(JSON.stringify(body), { status, headers });
}

function parseInviteRequest(value: unknown): InviteRequest {
  if (typeof value !== "object" || value === null) {
    throw new TypeError("Invalid invitation request.");
  }

  const input = value as Record<string, unknown>;
  const groupId = typeof input.groupId === "string" ? input.groupId : "";
  const email =
    typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const displayName =
    typeof input.displayName === "string" ? input.displayName.trim() : "";
  const role = input.role;

  if (
    !UUID_PATTERN.test(groupId) ||
    !EMAIL_PATTERN.test(email) ||
    email.length > 254 ||
    displayName.length < 1 ||
    displayName.length > 120 ||
    (role !== "admin" && role !== "operator")
  ) {
    throw new TypeError("Invalid invitation request.");
  }

  return { groupId, email, displayName, role };
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join(
    "",
  );
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

async function sha256Hex(value: string): Promise<string> {
  try {
    const bytes = new TextEncoder().encode(value);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
  } catch (error: unknown) {
    console.error("Invitation hash generation failed.", error);
    throw new Error("Invitation service unavailable.");
  }
}

Deno.serve(async (request: Request): Promise<Response> => {
  const requestId = crypto.randomUUID();

  try {
    const appOrigin = requiredEnv("APP_ORIGIN");
    const requestOrigin = request.headers.get("Origin") ?? "";
    const headers = corsHeaders(requestOrigin, appOrigin);
    const isAllowedOrigin =
      requestOrigin === "" || requestOrigin === appOrigin;

    if (request.method === "OPTIONS") {
      return new Response("ok", {
        status: requestOrigin === appOrigin ? 200 : 403,
        headers,
      });
    }

    if (request.method !== "POST" || !isAllowedOrigin) {
      return jsonResponse(
        { error: "Request not allowed.", requestId },
        403,
        headers,
      );
    }

    const authorization = request.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return jsonResponse(
        { error: "Unauthorized.", requestId },
        401,
        headers,
      );
    }

    const input = parseInviteRequest(await request.json());
    const supabaseUrl = requiredEnv("SUPABASE_URL");
    const anonKey = requiredEnv("SUPABASE_ANON_KEY");
    const serviceRoleKey = requiredEnv("SUPABASE_SERVICE_ROLE_KEY");
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false },
    });

    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();
    if (userError || !user) {
      return jsonResponse(
        { error: "Unauthorized.", requestId },
        401,
        headers,
      );
    }

    const { error: authorizationError } = await userClient.rpc(
      "authorize_invite",
      { p_group_id: input.groupId },
    );
    if (authorizationError) {
      return jsonResponse(
        { error: "You do not have permission for this action.", requestId },
        403,
        headers,
      );
    }

    const invitationId = crypto.randomUUID();
    const invitationToken = randomToken();
    const expiresAt = new Date(
      Date.now() + INVITATION_LIFETIME_MS,
    ).toISOString();
    const [tokenHash, emailHash] = await Promise.all([
      sha256Hex(invitationToken),
      sha256Hex(input.email),
    ]);
    const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    const { data: pendingData, error: pendingError } = await serviceClient.rpc(
      "service_create_pending_invitation",
      {
        p_invitation_id: invitationId,
        p_group_id: input.groupId,
        p_invited_by: user.id,
        p_email_hash: emailHash,
        p_token_hash: tokenHash,
        p_display_name: input.displayName,
        p_role: input.role,
        p_expires_at: expiresAt,
      },
    );

    if (pendingError) {
      const status = pendingError.message.includes("INVITE_ALREADY_PENDING")
        ? 409
        : 500;
      return jsonResponse(
        {
          error:
            status === 409
              ? "An invitation is already pending."
              : "Invitation could not be created.",
          requestId,
        },
        status,
        headers,
      );
    }

    const redirectUrl = new URL("/en/auth/callback", appOrigin);
    redirectUrl.searchParams.set("invitation", invitationToken);
    const { error: inviteError } =
      await serviceClient.auth.admin.inviteUserByEmail(input.email, {
        data: { display_name: input.displayName },
        redirectTo: redirectUrl.toString(),
      });

    if (inviteError) {
      await serviceClient.rpc("service_cancel_pending_invitation", {
        p_invitation_id: invitationId,
      });
      console.error("Supabase invitation delivery failed.", {
        requestId,
        code: inviteError.code,
      });
      return jsonResponse(
        { error: "Invitation could not be sent.", requestId },
        500,
        headers,
      );
    }

    const result = pendingData as PendingInvitationResult;
    return jsonResponse(
      {
        invitationId: result.invitationId,
        expiresAt: result.expiresAt,
        requestId,
      },
      200,
      headers,
    );
  } catch (error: unknown) {
    console.error("Invite group user failed.", { requestId, error });
    return jsonResponse(
      { error: "Something went wrong. Please try again.", requestId },
      error instanceof TypeError ? 400 : 500,
      { "Content-Type": "application/json" },
    );
  }
});
