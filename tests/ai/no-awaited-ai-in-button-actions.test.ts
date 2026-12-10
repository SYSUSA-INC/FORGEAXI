/**
 * BL-STAB-15 part 6 — a button never waits on an AI call through a
 * server action (`docs/design/BL-STAB-15_BACKGROUND_AI.md` §6).
 *
 * Next.js holds every click on a link while a server action runs, so a
 * server action a screen calls must not await the AI gateway, directly or
 * through anything it calls. A new long AI button is either a background
 * job (`startAiJob`: the work is handed to `runInBackground`, which this
 * check does not follow) or a plain request (a route handler, which may
 * call the action). The call graph is read from the source by
 * `tests/helpers/ai-reach.ts`.
 */
import { describe, expect, it } from "vitest";
import { analyseAiReach, screensCalling } from "../helpers/ai-reach";

describe("BL-STAB-15 part 6 — no button waits on AI through a server action", () => {
  const reach = analyseAiReach();

  it("finds the AI calls behind server actions (the check is not empty)", () => {
    // Plain requests built in parts 2 to 5: their routes call these actions.
    for (const key of [
      "src/app/(app)/opportunities/[id]/partners/actions.ts#rankPartnersAction",
      "src/app/(app)/palette/actions.ts#askBrainAction",
      "src/app/(app)/admin/gold-set/actions.ts#draftGoldAnnotationsAction",
    ]) {
      expect(reach.actions.get(key)?.at(-1), key).toMatch(/^src\/lib\/ai\.ts#/);
      expect(screensCalling(reach, key), key).toEqual([]);
    }
  });

  it("does not follow work a job hands to runInBackground", () => {
    for (const key of [
      "src/app/(app)/settings/company-model/actions.ts#startCompanyModelBuildAction",
      "src/app/(app)/opportunities/[id]/analysis/actions.ts#startAnalysisAction",
    ]) {
      expect(reach.files.has(key.split("#")[0]!), key).toBe(true);
      expect(reach.actions.has(key), key).toBe(false);
    }
  });

  it("no screen calls a server action that awaits an AI call", () => {
    const held = [...reach.actions]
      .map(([key, path]) => ({ key, screens: screensCalling(reach, key), path }))
      .filter((a) => a.screens.length > 0)
      .map((a) => `${a.key}\n  called from ${a.screens.join(", ")}\n  waits on ${a.path.slice(1).join(" → ")}`);
    expect(held, "Make it a background job (startAiJob) or a plain request (a route handler and requestAnswer)").toEqual([]);
  });
});
