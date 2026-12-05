/**
 * BL-DASHBOARD-VISUAL — the numbers behind the Dashboard's pictures: the
 * headline, the deadline dots, the outcomes, new opportunities by month
 * and the value by stage. Pure functions, a fixed clock.
 */
import { describe, expect, it } from "vitest";
import { dashboardHeadline, daysFrom, deadlineDots, monthlyAdded, outcomes, valueByStage } from "@/lib/dashboard-charts";

const now = new Date("2026-12-05T15:00:00Z");
const day = (n: number) => new Date(now.getTime() + n * 86_400_000);
const row = (id: string, stage: string, due: number | null, low = "", high = "", created = now) => ({
  id,
  title: id,
  agency: "A",
  stage: stage as never,
  valueLow: low,
  valueHigh: high,
  responseDueDate: due === null ? null : day(due),
  createdAt: created,
});

const rows = [
  row("cap", "capture", 10, "10M", "20M", new Date("2026-12-01T00:00:00Z")),
  row("dev", "writing", 40, "4M", "", new Date("2026-11-15T00:00:00Z")),
  row("late", "qualification", -3, "1M", "1M", new Date("2026-06-02T00:00:00Z")),
  row("exp", "identified", -2, "9M", "9M"), // expired: Identified past its date
  row("far", "submitted", 120, "", ""),
  row("won", "won", -30, "6M", "8M", new Date("2025-11-30T00:00:00Z")),
  row("lost", "lost", -60, "2M", "2M"),
  row("nb", "no_bid", null),
];

describe("BL-DASHBOARD-VISUAL — the Dashboard's numbers", () => {
  it("counts days in UTC calendar days", () => {
    expect(daysFrom(now, new Date("2026-12-06T00:30:00Z"))).toBe(1);
    expect(daysFrom(now, new Date("2026-12-05T23:59:00Z"))).toBe(0);
  });

  it("the headline counts live pursuits only, their value, due in 30 days and overdue", () => {
    expect(dashboardHeadline(rows, now)).toEqual({ active: 4, pipelineValue: 15e6 + 4e6 + 1e6, dueIn30: 1, overdue: 1 });
  });

  it("deadline dots: live pursuits from 14 days back to 90 ahead, nearest first, never expired or closed ones", () => {
    expect(deadlineDots(rows, now).map((d) => [d.id, d.days])).toEqual([
      ["late", -3],
      ["cap", 10],
      ["dev", 40],
    ]);
  });

  it("outcomes: won over won-plus-lost, no-bids apart, with values", () => {
    expect(outcomes(rows)).toEqual({ won: 1, lost: 1, noBid: 1, wonValue: 7e6, lostValue: 2e6, winRate: 50 });
    expect(outcomes([row("x", "capture", 1)]).winRate).toBeNull();
  });

  it("new opportunities by month: twelve months ending this one, by creation date", () => {
    const m = monthlyAdded(rows, now);
    expect(m).toHaveLength(12);
    expect(m[0]!.key).toBe("2026-01");
    expect(m[11]).toMatchObject({ key: "2026-12", label: "Dec" });
    expect(m[11]!.count).toBe(5); // cap, exp, far, lost, nb
    expect(m[10]).toMatchObject({ key: "2026-11", count: 1, value: 4e6 });
    expect(m[5]).toMatchObject({ key: "2026-06", count: 1 });
    expect(m.reduce((n, x) => n + x.count, 0)).toBe(7); // "won" (2025-11) is outside the window
  });

  it("value by stage: live pursuits only, writing counted as Developed, largest first, no empty slices", () => {
    expect(valueByStage(rows, now)).toEqual([
      { key: "capture", value: 15e6, count: 1 },
      { key: "pre_proposal", value: 4e6, count: 1 },
      { key: "qualification", value: 1e6, count: 1 },
    ]);
  });
});
