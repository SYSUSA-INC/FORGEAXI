import { describe, expect, it } from "vitest";
import { EXPIRED_KEY, EXPIRED_SHOWN_DAYS, EXPIRING_STAGES, dateHasPassed, daysPastDue, isExpired, isHiddenExpired, splitExpired } from "@/lib/opportunity-expired";
import { buildStageStats } from "@/app/(app)/opportunities/stage-stats";

const now = new Date("2026-12-02T15:00:00Z");

describe("BL-EVAL-EXPIRED: the one rule for expired", () => {
  it("starts the day after the response date, not on it", () => {
    // A date typed by hand is stored as UTC midnight of the due day.
    expect(dateHasPassed(new Date("2026-12-02T00:00:00Z"), now)).toBe(false);
    // A deadline earlier the same day has passed as an instant, but the day is not over.
    expect(dateHasPassed(new Date("2026-12-02T10:00:00Z"), now)).toBe(false);
    expect(dateHasPassed(new Date("2026-12-01T23:59:59Z"), now)).toBe(true);
    expect(dateHasPassed(new Date("2026-12-03T00:00:00Z"), now)).toBe(false);
  });

  it("reads ISO strings, and is false with no date or an unreadable one", () => {
    expect(dateHasPassed("2026-11-30T00:00:00.000Z", now)).toBe(true);
    expect(dateHasPassed(null, now)).toBe(false);
    expect(dateHasPassed(undefined, now)).toBe(false);
    expect(dateHasPassed("not a date", now)).toBe(false);
  });

  it("applies only at the stages that work toward the date", () => {
    const past = new Date("2026-11-20T00:00:00Z");
    for (const stage of EXPIRING_STAGES) expect(isExpired({ stage, responseDueDate: past }, now)).toBe(true);
    for (const stage of ["submitted", "won", "lost", "no_bid"] as const) expect(isExpired({ stage, responseDueDate: past }, now)).toBe(false);
  });

  it("comes back by itself when the date moves", () => {
    const o = { stage: "identified" as const, responseDueDate: new Date("2026-11-20T00:00:00Z") };
    expect(isExpired(o, now)).toBe(true);
    expect(isExpired({ ...o, responseDueDate: new Date("2026-12-20T00:00:00Z") }, now)).toBe(false);
  });

  it("splits a list: live (order kept), expired within 7 days (most recently passed first), hidden", () => {
    const rows = [
      { id: "a", stage: "identified" as const, responseDueDate: "2026-11-01T00:00:00Z" },
      { id: "b", stage: "identified" as const, responseDueDate: "2026-12-09T00:00:00Z" },
      { id: "c", stage: "sources_sought" as const, responseDueDate: null },
      { id: "d", stage: "capture" as const, responseDueDate: "2026-11-26T00:00:00Z" },
      { id: "e", stage: "sources_sought" as const, responseDueDate: "2026-12-01T00:00:00Z" },
    ];
    const { live, expired, hidden } = splitExpired(rows, now);
    expect(live.map((r) => r.id)).toEqual(["b", "c"]);
    expect(expired.map((r) => r.id)).toEqual(["e", "d"]);
    expect(hidden.map((r) => r.id)).toEqual(["a"]);
  });
});

describe("BL-PIPELINE-EXPIRED: every stage before Submitted expires; hidden after 7 days", () => {
  it("expires at every stage before Submitted (decision 27)", () => {
    expect([...EXPIRING_STAGES].sort()).toEqual(["capture", "identified", "pre_proposal", "qualification", "sources_sought", "writing"]);
  });

  it("counts whole UTC days past the date", () => {
    expect(daysPastDue("2026-12-02T00:00:00Z", now)).toBe(0);
    expect(daysPastDue("2026-12-01T00:00:00Z", now)).toBe(1);
    expect(daysPastDue("2026-12-05T00:00:00Z", now)).toBe(-3);
    expect(daysPastDue(null, now)).toBeNull();
    expect(daysPastDue("not a date", now)).toBeNull();
  });

  it("is shown for 7 days after the date, hidden from the 8th", () => {
    expect(EXPIRED_SHOWN_DAYS).toBe(7);
    const at = (due: string) => ({ stage: "qualification" as const, responseDueDate: due });
    expect(isHiddenExpired(at("2026-12-01T00:00:00Z"), now)).toBe(false); // 1 day
    expect(isHiddenExpired(at("2026-11-25T00:00:00Z"), now)).toBe(false); // 7 days
    expect(isHiddenExpired(at("2026-11-24T00:00:00Z"), now)).toBe(true); // 8 days
    // Never hidden when not expired: Submitted, or a date still ahead.
    expect(isHiddenExpired({ stage: "submitted", responseDueDate: "2026-10-01T00:00:00Z" }, now)).toBe(false);
    expect(isHiddenExpired(at("2026-12-20T00:00:00Z"), now)).toBe(false);
  });

  it("comes back when the date is corrected", () => {
    const o = { stage: "capture" as const, responseDueDate: new Date("2026-10-01T00:00:00Z") };
    expect(isHiddenExpired(o, now)).toBe(true);
    expect(isHiddenExpired({ ...o, responseDueDate: new Date("2026-12-31T00:00:00Z") }, now)).toBe(false);
    expect(isExpired({ ...o, responseDueDate: new Date("2026-12-31T00:00:00Z") }, now)).toBe(false);
  });
});

describe("BL-EVAL-EXPIRED: the tiles", () => {
  const row = (stage: string, due: string | null, valueLow = "") =>
    ({ stage, responseDueDate: due ? new Date(due) : null, valueLow, valueHigh: "" }) as Parameters<typeof buildStageStats>[0][number];

  it("counts an expired opportunity under Expired and not at its stage", () => {
    const stats = buildStageStats([row("identified", "2026-11-01T00:00:00Z", "$100,000"), row("identified", "2026-12-09T00:00:00Z"), row("identified", null), row("sources_sought", "2026-11-15T00:00:00Z")], now);
    expect(stats.identified?.count).toBe(2);
    expect(stats.identified?.pastDueCount).toBe(0);
    expect(stats.identified?.totalValueLow).toBe(0);
    expect(stats.sources_sought).toBeUndefined();
    expect(stats[EXPIRED_KEY]?.count).toBe(2);
    expect(stats[EXPIRED_KEY]?.totalValueLow).toBe(100_000);
    expect(stats[EXPIRED_KEY]?.soonestDue).toBeNull();
  });

  it("every opportunity is counted exactly once", () => {
    const rows = [row("identified", "2026-11-01T00:00:00Z"), row("capture", "2026-11-01T00:00:00Z"), row("won", "2026-11-01T00:00:00Z"), row("identified", "2026-12-30T00:00:00Z")];
    const stats = buildStageStats(rows, now);
    expect(Object.values(stats).reduce((n, s) => n + s.count, 0)).toBe(rows.length);
  });

  it("on the due day itself a stage reads due, not past due", () => {
    const stats = buildStageStats([row("capture", "2026-12-02T00:00:00Z")], now);
    expect(stats.capture?.pastDueCount).toBe(0);
    expect(stats.capture?.soonestDue).toEqual(new Date("2026-12-02T00:00:00Z"));
  });
});
