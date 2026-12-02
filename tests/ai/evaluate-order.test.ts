import { describe, expect, it } from "vitest";
import { evaluateOrder } from "@/lib/opportunity-decision";

/** BL-EVAL-ORDER — the Evaluate list: questions waiting first, the earliest response date on top, expired last. */
describe("evaluateOrder", () => {
  const row = (id: string, questions: number, answered: number, days: number | null) => ({ id, questions, answered, days });
  it("puts the opportunities with capability rows to answer first, each group by earliest response date", () => {
    const rows = [row("no-matrix-soon", 0, 0, 3), row("answer-late", 38, 1, 352), row("no-matrix-late", 0, 0, 40), row("answer-soon", 26, 0, 16)];
    expect(evaluateOrder(rows).map((r) => r.id)).toEqual(["answer-soon", "answer-late", "no-matrix-soon", "no-matrix-late"]);
  });
  it("puts an opportunity with no date after the dated ones, and an expired one last in its group", () => {
    const rows = [row("expired", 26, 0, -5), row("undated", 10, 2, null), row("open", 38, 1, 352), row("expired-older", 5, 0, -30), row("plain-expired", 0, 0, -1), row("plain-open", 0, 0, 9)];
    expect(evaluateOrder(rows).map((r) => r.id)).toEqual(["open", "undated", "expired-older", "expired", "plain-open", "plain-expired"]);
  });
  it("treats a complete matrix like the rest, and leaves the input untouched", () => {
    const rows = [row("complete", 4, 4, 1), row("answer", 4, 3, 90)];
    expect(evaluateOrder(rows).map((r) => r.id)).toEqual(["answer", "complete"]);
    expect(rows[0].id).toBe("complete");
  });
});
