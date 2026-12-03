import { describe, expect, it } from "vitest";
import { scoutJobCriteria, scoutJobOptions, scoutRunMessage } from "@/lib/scout-job-logic";

describe("BL-STAB-15 part 4a — a scout run's job payload and words", () => {
  it("carries the bar's criteria and reads them back as the scout's", () => {
    expect(scoutJobOptions(undefined)).toEqual({});
    const opts = scoutJobOptions({ keywords: "zero trust; help desk\ncloud", extraNaics: "541512, ", postedDaysBack: 0 });
    expect(opts).toEqual({ keywords: "zero trust; help desk\ncloud", extraNaics: "541512, ", postedDaysBack: 3 });
    expect(scoutJobCriteria(opts)).toEqual({ keywords: ["zero trust", "help desk", "cloud"], extraNaics: ["541512"], postedDaysBack: 3 });
    expect(scoutJobCriteria({ mode: "search" })).toBeNull();
  });

  it("says what a search and a backfill found", () => {
    const s = { found: 4, created: 1, triaged: 1, errors: 2, note: "SAM.gov was slow." };
    expect(scoutRunMessage("search", s)).toBe("Found 4, 1 new, 1 reviewed by the AI, 2 errors. SAM.gov was slow.");
    expect(scoutRunMessage("onboarding", { ...s, errors: 0, note: "" })).toBe("Found 4, 1 new, 1 reviewed by the AI.");
    expect(scoutRunMessage("backfill", s)).toBe("Read everything still open in your codes: 4 found, 1 new. SAM.gov was slow.");
  });
});
