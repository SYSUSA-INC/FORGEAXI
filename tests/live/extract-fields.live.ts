/**
 * BL-EXTRACT-FIELDS — per-field accuracy of the live read, on the sample
 * documents in tests/fixtures/extract-fields. Not part of `npm test`: it
 * calls the real model. Run with
 *
 *   ANTHROPIC_API_KEY=… DATABASE_URL=<test db> npm run eval:extract-fields
 *
 * It runs exactly the production front-matter read
 * (`readSolicitationFrontMatter`: the prompt, the AI call, the cleaning
 * and the fill-in from the text), prints each field's score across the
 * documents, what went wrong where, and the tokens and cost per
 * document, and writes the same as JSON to EXTRACT_EVAL_OUT when set.
 */
import { writeFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readSolicitationFrontMatter } from "@/lib/solicitation-extract";
import { createTwoTenants, type TwoTenantFixture } from "../helpers/fixtures";
import { fieldTable, loadSamples, scoreRead, type Outcome, type Read } from "../helpers/extract-fields";

/** US dollars per million tokens (the standard class's model): input, cached read, cache write, output. */
const PRICE = { input: 3, cacheRead: 0.3, cacheWrite: 3.75, output: 15 };

describe("BL-EXTRACT-FIELDS — live per-field accuracy", () => {
  let fx: TwoTenantFixture;
  beforeAll(async () => {
    fx = await createTwoTenants("extract-fields-live");
  });
  afterAll(async () => {
    await fx?.cleanup();
  });

  it("reads every sample document", async () => {
    const samples = loadSamples();
    const scores: Record<string, Outcome>[] = [];
    const runs: unknown[] = [];
    for (const sample of samples) {
      const res = await readSolicitationFrontMatter(fx.orgA.organizationId, sample.text);
      expect(res.ok, res.ok ? "" : res.error).toBe(true);
      if (!res.ok) continue;
      expect(res.ai.stubbed, "ANTHROPIC_API_KEY is not set: the read was stubbed").toBe(false);
      const d = res.data;
      const read: Read = {
        title: d.title,
        agency: [d.agency, d.office].filter(Boolean).join(" · "),
        solicitationNumber: d.solicitationNumber,
        type: d.type,
        naicsCode: d.naicsCode,
        setAside: d.setAside,
        responseDueDate: d.responseDueDate,
        ...d.details,
      };
      const score = scoreRead(sample, read);
      scores.push(score);
      const cached = res.ai.cacheReadTokens ?? 0;
      const written = res.ai.cacheWriteTokens ?? 0;
      const input = (res.ai.inputTokens ?? 0) - cached - written;
      const cost =
        (input * PRICE.input + cached * PRICE.cacheRead + written * PRICE.cacheWrite + (res.ai.outputTokens ?? 0) * PRICE.output) / 1e6;
      const wrong = Object.entries(score)
        .filter(([, o]) => o !== "right" && o !== "empty")
        .map(([f, o]) => `${f} ${o} (read "${String(read[f as keyof Read] ?? "")}", expected ${JSON.stringify(sample.expected[f as keyof Read])})`);
      runs.push({ sample: sample.name, chars: sample.text.length, model: res.ai.model, inputTokens: res.ai.inputTokens, outputTokens: res.ai.outputTokens, costUsd: Number(cost.toFixed(4)), wrong, read });
      console.log(`\n${sample.name} — ${sample.text.length.toLocaleString("en-US")} chars, ${res.ai.model}, in ${res.ai.inputTokens} / out ${res.ai.outputTokens} tokens, $${cost.toFixed(4)}`);
      for (const w of wrong) console.log(`  ✗ ${w}`);
    }
    const table = fieldTable(scores as never);
    console.log("\nField                 Correct");
    for (const row of table) console.log(`${row.field.padEnd(22)}${row.correct}/${row.total}${row.misses.length ? `  (${row.misses.join(", ")})` : ""}`);
    const correct = table.reduce((n, r) => n + r.correct, 0);
    const total = table.reduce((n, r) => n + r.total, 0);
    console.log(`\nAll fields: ${correct}/${total} (${Math.round((100 * correct) / total)}%)`);
    if (process.env.EXTRACT_EVAL_OUT) writeFileSync(process.env.EXTRACT_EVAL_OUT, JSON.stringify({ table, correct, total, runs }, null, 2));
  });
});
