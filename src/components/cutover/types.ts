import type {
  CutoverDraft,
  CutoverLineRow,
  CutoverValidation,
} from "@/types/cutover";
import type { UUID } from "@/types/domain";

export interface CutoverWizardContext {
  locale: string;
  groupId: UUID;
  asOfDateDefault: string;
  draft: CutoverDraft | null;
  lines: CutoverLineRow[];
  validation: CutoverValidation | null;
}

export interface CutoverStepProps {
  context: CutoverWizardContext;
  onDraftChange: (draft: CutoverDraft) => void;
  onValidationChange: (validation: CutoverValidation | null) => void;
  onRefresh: () => void;
}

export function linesOfKind(
  lines: CutoverLineRow[],
  kind: CutoverLineRow["kind"],
): CutoverLineRow[] {
  return lines.filter((line) => line.kind === kind);
}
