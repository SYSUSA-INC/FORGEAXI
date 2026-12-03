import { describe, expect, it } from "vitest";
import { buildFunnelData } from "@/app/(app)/pipeline/funnel-stats";

const row = (stage: string) =>
  ({ stage, pWin: 50, valueLow: "", valueHigh: "" }) as Parameters<typeof buildFunnelData>[0][number];

describe("buildFunnelData reached counts (BL-PIPE-FUNNEL)", () => {
  const data = buildFunnelData(
    ["identified", "identified", "qualification", "pre_proposal", "submitted", "won", "lost", "no_bid"].map(row),
  );
  const reached = Object.fromEntries([...data.active, ...data.closed].map((s) => [s.key, s.reached]));
  const conversion = Object.fromEntries([...data.active, ...data.closed].map((s) => [s.key, s.conversion]));

  it("counts everyone that got at least as far as each stage", () => {
    expect(reached).toMatchObject({
      identified: 8,
      sources_sought: 6,
      qualification: 6,
      capture: 4,
      pre_proposal: 4,
      submitted: 3,
      won: 1,
    });
  });

  it("reads a lost bid as reaching Submitted and a no-bid as leaving at Qualification", () => {
    expect(reached.submitted).toBe(3);
    expect(reached.capture).toBe(4);
  });

  it("gives the share of the previous stage that got here, and none for the first", () => {
    expect(conversion.identified).toBeNull();
    expect(conversion.submitted).toBeCloseTo(3 / 4);
    expect(conversion.won).toBeCloseTo(1 / 3);
  });

  it("keeps lost and no-bid off the funnel geometry", () => {
    expect(reached.lost).toBe(1);
    expect(reached.no_bid).toBe(1);
    expect(conversion.lost).toBeNull();
    expect(data.winRate).toBe(50);
  });
});

describe("buildFunnelData — the horizontal funnel's ends (BL-PIPELINE-FUNNEL-H)", () => {
  const v = (stage: string, valueHigh: string, valueLow = "") =>
    ({ stage, pWin: 50, valueLow, valueHigh }) as Parameters<typeof buildFunnelData>[0][number];
  const data = buildFunnelData([
    v("identified", "$2M"),
    v("sources_sought", "$4M", "$2M"), // full value is the midpoint: $3M
    v("qualification", "$1M"),
    v("submitted", "$5M"),
    v("won", "$6M"),
    v("lost", "$1M"),
    v("no_bid", "$9M"),
  ]);

  it("sums the full value entered, per stage now and submitted", () => {
    expect(data.totalValue).toBe(27_000_000);
    expect(data.active.find((s) => s.key === "sources_sought")!.value).toBe(3_000_000);
    // Submitted: the submitted one, the won one and the lost one.
    expect(data.submittedCount).toBe(3);
    expect(data.submittedValue).toBe(12_000_000);
    expect(data.wonCount).toBe(1);
    expect(data.wonValue).toBe(6_000_000);
  });

  it("counts selected as reaching Qualified without a no-bid", () => {
    // qualification, submitted, won, lost reached Qualified; the no-bid is read there too but was not selected.
    expect(data.selectedCount).toBe(4);
  });
});
