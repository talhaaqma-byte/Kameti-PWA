import type {
  ActionFailure,
  BusinessErrorCode,
} from "@/types/actions";
import type { UUID } from "@/types/domain";

export function newRequestId(): UUID {
  return crypto.randomUUID() as UUID;
}

export function createActionFailure(
  requestId: UUID,
  code: BusinessErrorCode,
  messageKey = `errors.${code.toLowerCase()}`,
  retryable = false,
): ActionFailure {
  return {
    ok: false,
    requestId,
    error: {
      code,
      messageKey,
      retryable,
    },
  };
}
