import { parseBusinessDate } from "@/lib/dates/business-date";
import type { UUID } from "@/types/domain";
import { isGroupQueryKey, queryKeys } from "./queryKeys";

const GROUP_ID = "00000000-0000-4000-8000-000000000001" as UUID;

describe("query key factory", () => {
  it("normalizes filter order and removes undefined values", () => {
    const first = queryKeys.people(GROUP_ID, {
      status: "active",
      search: "Ayesha",
      ignored: undefined,
    });
    const second = queryKeys.people(GROUP_ID, {
      search: "Ayesha",
      status: "active",
    });

    expect(first).toEqual(second);
  });

  it("keeps business date and group scope in financial keys", () => {
    const key = queryKeys.todayActivity(
      GROUP_ID,
      parseBusinessDate("2026-08-27"),
    );

    expect(key).toEqual(["todayActivity", GROUP_ID, "2026-08-27"]);
    expect(isGroupQueryKey(key, GROUP_ID)).toBe(true);
  });
});
