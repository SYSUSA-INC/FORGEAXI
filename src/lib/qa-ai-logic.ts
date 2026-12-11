/**
 * BL-STAB-5b — the AI's two jobs on contracting officer Q&A, pure parts:
 *
 *  - reading the question/answer pairs out of a Q&A file whose layout the
 *    rules could not read (`qa_read`), keeping only pairs whose question
 *    and answer are found in the file's own text;
 *  - writing, for each answer, what the proposal response should change
 *    because of it (`qa_suggest`), from the answer and the requirements
 *    it was matched to; "" where nothing needs to change.
 *
 * No database or provider here, so the prompts can be versioned and
 * tested from fixtures.
 */
import { z } from "zod";
import type { AIMessage } from "@/lib/ai";
import { QA_LIMITS, qaDedupeKey, type QaPair } from "@/lib/solicitation-qa-logic";

/** Text sent to the reader: the start of the file, enough for a long Q&A. */
export const QA_READ_MAX_CHARS = 60_000;
/** Answers given suggestions in one run. */
export const QA_SUGGEST_MAX_PAIRS = 60;
export const QA_SUGGESTION_MAX_CHARS = 600;

export const qaReadSchema = z.object({
  pairs: z
    .array(
      z.object({
        question: z.string().describe("The question, copied from the file."),
        answer: z.string().describe("The Government's answer, copied from the file. Empty when the question was not answered."),
      }),
    )
    .describe("Every question/answer pair in the file, in the file's order."),
});
export type QaReadOutput = z.infer<typeof qaReadSchema>;

export function buildQaReadPrompt(input: { fileName: string; text: string }): { system: string; messages: AIMessage[] } {
  const system = [
    "You read a contracting officer's questions-and-answers document released for a government solicitation.",
    "List every question an offeror asked and the Government's answer to it, in the document's order.",
    "Copy the words from the document; do not summarise, reword or add anything. Leave the answer empty when a question was not answered.",
    "Ignore cover pages, headers, footers and instructions that are not a question or an answer.",
  ].join("\n");
  const messages: AIMessage[] = [
    {
      role: "user",
      content: `File: ${input.fileName}\n\n<document>\n${input.text.slice(0, QA_READ_MAX_CHARS)}\n</document>`,
    },
  ];
  return { system, messages };
}

function squash(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/**
 * The AI's pairs that rest on the file: an answered pair whose question
 * and answer each appear in the file's text (compared ignoring case,
 * spacing and punctuation; the first 80 characters are enough, so a
 * long answer re-flowed across a page break still counts). Duplicates
 * dropped, numbered in order.
 */
export function validateQaRead(output: QaReadOutput, text: string): { pairs: QaPair[]; dropped: number } {
  const hay = squash(text);
  const found = (s: string) => {
    const needle = squash(s).slice(0, 80);
    return needle.length > 0 && hay.includes(needle);
  };
  const seen = new Set<string>();
  const pairs: QaPair[] = [];
  let dropped = 0;
  for (const p of output.pairs) {
    const question = p.question.replace(/\s+/g, " ").trim().slice(0, QA_LIMITS.maxQuestionChars);
    const answer = p.answer.replace(/\s+/g, " ").trim().slice(0, QA_LIMITS.maxAnswerChars);
    if (!answer) continue;
    if (!found(question) || !found(answer)) {
      dropped++;
      continue;
    }
    const k = qaDedupeKey(question, answer);
    if (seen.has(k)) continue;
    seen.add(k);
    pairs.push({ ordinal: pairs.length + 1, question, answer });
    if (pairs.length >= QA_LIMITS.maxPairs) break;
  }
  return { pairs, dropped };
}

export const qaSuggestSchema = z.object({
  suggestions: z
    .array(
      z.object({
        n: z.number().int().describe("The number of the answer, as given."),
        suggestion: z
          .string()
          .describe("One or two sentences: what the proposal should now say or do differently because of this answer. Empty when the answer changes nothing for the proposal."),
      }),
    )
    .describe("One entry per answer given."),
});
export type QaSuggestOutput = z.infer<typeof qaSuggestSchema>;

export type QaSuggestInput = {
  solicitation: { title: string; agency: string };
  answers: { n: number; question: string; answer: string; requirements: { ref: string; text: string }[] }[];
};

export function buildQaSuggestPrompt(input: QaSuggestInput): { system: string; messages: AIMessage[] } {
  const system = [
    "You help a proposal team respond to a government solicitation.",
    "The contracting officer has answered offerors' questions. For each numbered answer, say in one or two sentences what the team's proposal should now say or do differently because of it: a page limit, a format, a staffing or pricing assumption, a deliverable, a requirement that was added, removed or clarified.",
    "Rest each suggestion on the answer and the requirements listed with it; do not invent facts. Name the requirement reference when there is one.",
    "Leave the suggestion empty when the answer changes nothing for the proposal (it only confirms what the solicitation already says, or concerns another offeror's situation).",
  ].join("\n");
  const blocks = input.answers.map((a) => {
    const reqs = a.requirements.length
      ? a.requirements.map((r) => `   - ${r.ref ? `${r.ref}: ` : ""}${r.text}`).join("\n")
      : "   - (no requirement matched)";
    return `${a.n}. Question: ${a.question}\n   Answer: ${a.answer}\n   Requirements it was matched to:\n${reqs}`;
  });
  const messages: AIMessage[] = [
    {
      role: "user",
      content: `Solicitation: ${input.solicitation.title || "(untitled)"}${input.solicitation.agency ? `, ${input.solicitation.agency}` : ""}\n\n<answers>\n${blocks.join("\n\n")}\n</answers>`,
    },
  ];
  return { system, messages };
}

/** The suggestions by answer number; unknown numbers dropped, text trimmed and capped. */
export function validateQaSuggest(output: QaSuggestOutput, numbers: readonly number[]): Map<number, string> {
  const allowed = new Set(numbers);
  const out = new Map<number, string>();
  for (const s of output.suggestions) {
    if (!allowed.has(s.n) || out.has(s.n)) continue;
    out.set(s.n, s.suggestion.replace(/\s+/g, " ").trim().slice(0, QA_SUGGESTION_MAX_CHARS));
  }
  return out;
}
