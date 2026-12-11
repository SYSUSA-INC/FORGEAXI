import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { knowledgeEntries } from "@/db/schema";
import { readableText } from "@/lib/samgov-match";

/**
 * BL-STAB-14b item 9a (owner, 2026-12-10: "Knowledge base (Recommended)") —
 * the company's one past-performance list: the Knowledge base's entries of
 * kind past_performance, not archived, newest first. Settings' old list was
 * copied into entries by migration 0224 (metadata source "settings",
 * settingsId the old record id); a USAspending import keeps the award's
 * agency, id, amount and dates under its own keys, read here as the same
 * fields. Every reader (drafting, Scout fit, the company model, Suggest
 * answers, the compliance evidence dock) reads this list.
 */
export type PastPerformanceRecord = {
  /** The knowledge entry's id. */
  id: string;
  /** The Settings record this entry was copied from, if any (old `pp:<id>` citations). */
  settingsId: string | null;
  /**
   * The id cited as `pp:<ref>` and kept in a company model's sources: the
   * Settings id for a copied record, so an approved model and its older
   * citations still resolve, else the entry's id.
   */
  ref: string;
  title: string;
  customer: string;
  contract: string;
  value: string;
  periodStart: string;
  periodEnd: string;
  description: string;
};

type Meta = Record<string, string | number | boolean>;

const str = (m: Meta, ...keys: string[]): string => {
  for (const k of keys) {
    const v = m[k];
    if (v !== undefined && v !== null && String(v).trim()) return String(v).trim();
  }
  return "";
};

/** Pure: one entry row as a past-performance record. */
export function toPastPerformanceRecord(row: { id: string; title: string; body: string; metadata: Meta | null }): PastPerformanceRecord {
  const m = row.metadata ?? {};
  const settingsId = str(m, "settingsId");
  return {
    id: row.id,
    settingsId: settingsId || null,
    ref: settingsId || row.id,
    title: row.title,
    customer: str(m, "customer", "awardingAgency", "agency"),
    contract: str(m, "contract", "awardId"),
    value: str(m, "value", "amount", "awardValue"),
    periodStart: str(m, "periodStart", "startDate"),
    periodEnd: str(m, "periodEnd", "endDate"),
    description: readableText(row.body),
  };
}

/** A short name: "customer · contract", else the entry's title. */
export function pastPerformanceLabel(p: PastPerformanceRecord): string {
  return [p.customer, p.contract].filter(Boolean).join(" — ") || p.title || "Past performance";
}

export async function listPastPerformance(organizationId: string, opts: { limit?: number } = {}): Promise<PastPerformanceRecord[]> {
  const rows = await db
    .select({ id: knowledgeEntries.id, title: knowledgeEntries.title, body: knowledgeEntries.body, metadata: knowledgeEntries.metadata })
    .from(knowledgeEntries)
    .where(
      and(
        eq(knowledgeEntries.organizationId, organizationId),
        eq(knowledgeEntries.kind, "past_performance"),
        isNull(knowledgeEntries.archivedAt),
      ),
    )
    .orderBy(desc(knowledgeEntries.updatedAt), desc(knowledgeEntries.id))
    .limit(opts.limit ?? 200);
  return rows.map(toPastPerformanceRecord);
}
