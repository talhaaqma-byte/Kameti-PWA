import { createServerSupabase } from "@/lib/supabase/server";
import {
  createMappedRequestId,
  mapRpcErrorToActionFailure,
} from "@/lib/errors/map-rpc-error";
import { logError, redactError } from "@/lib/logging/logger";
import type { ActionResult } from "@/types/actions";
import type { Database } from "@/types/database.generated";

type PublicFunctions = Database["public"]["Functions"];

export async function callRpc<
  TName extends keyof PublicFunctions & string,
  TResult,
>(
  name: TName,
  args: PublicFunctions[TName]["Args"],
  parse: (data: unknown) => TResult | null,
): Promise<ActionResult<TResult>> {
  const requestId = createMappedRequestId();
  const started = Date.now();

  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.rpc(
      name,
      args as never,
    );

    if (error) {
      logError({
        requestId,
        operation: name,
        code: "RPC_ERROR",
        durationMs: Date.now() - started,
        message: redactError(error).message,
      });
      return mapRpcErrorToActionFailure(requestId, error.message);
    }

    const parsed = parse(data);
    if (parsed === null) {
      logError({
        requestId,
        operation: name,
        code: "RESPONSE_VALIDATION_FAILED",
        durationMs: Date.now() - started,
        message: "RPC response failed validation.",
      });
      return mapRpcErrorToActionFailure(requestId, "INTERNAL_ERROR");
    }

    return {
      ok: true,
      requestId,
      replayed: Boolean(
        typeof parsed === "object" &&
          parsed !== null &&
          "replayed" in parsed &&
          (parsed as { replayed?: boolean }).replayed,
      ),
      data: parsed,
    };
  } catch (error: unknown) {
    const redacted = redactError(error);
    logError({
      requestId,
      operation: name,
      code: "INTERNAL_ERROR",
      durationMs: Date.now() - started,
      message: `${redacted.name}: ${redacted.message}`,
    });
    return mapRpcErrorToActionFailure(requestId, "INTERNAL_ERROR");
  }
}
