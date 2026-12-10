import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import type { z } from "zod";
import { db } from "@/db";
import { organizationPortals } from "@/db/schema";
import { completeStructuredForTenant, getAIProviderStatus } from "@/lib/ai";
import { recordAudit } from "@/lib/audit-log";
import { createBidFinds } from "@/lib/inbound-bids";
import { cleanBids, type InboundBid } from "@/lib/inbound-bids-logic";
import {
  acceptedListUrl,
  buildPortalFinderPrompt,
  buildPortalListPrompt,
  listChunks,
  MAX_FINDS_PER_READ,
  portalListFinderSchema,
  portalListSchema,
  portalNoticeId,
  type PageSnapshot,
  type ReadGathered,
} from "@/lib/portal-list-logic";
import { enforceQuota, ensureFeature, FeatureGateError, QuotaExceededError, refundQuota } from "@/lib/subscription-gates";

/**
 * BL-SCOUT-PORTAL-LOGIN part 2b — after a portal's sign-in, its list of open
 * opportunities read into Scout (`docs/design/BL-SCOUT-PORTAL-LOGIN.md` §6
 * steps 2 and 3, §9). Called by the `portal_read` job (`lib/portal-read.ts`)
 * with what the browser gathered, already scrubbed of the username and
 * password: nothing here sees either.
 *
 * - No list kept yet: one AI request picks the list among the page after
 *   the sign-in and up to 3 pages it links to; an address the browser saw
 *   is kept (so later reads follow it without the AI) and, when that page
 *   was gathered, it is read at once. When none is the list the portal
 *   reads **Needs attention: show us the list** and an admin pastes the
 *   address once.
 * - A list kept: its pages (at most 20) are read by the AI, one request a
 *   chunk, with the bid emails' schema and clean-up, and become Scout finds
 *   (`portal_login`), deduplicated by solicitation number against every
 *   source and the pipeline.
 * Every AI request is the company's (`portal_read`): the plan, the monthly
 * allowance (reserved before, given back when it never reached the model)
 * and the token caps apply. Audit `portal.read`.
 */

type Portal = { id: string; name: string; listUrl: string | null };
type Actor = { userId: string | null; email: string | null };

export type ListReadResult = { message: string; finds: number; created: number; aiRequests: number; pages: number; listFound: boolean };

const SHOW_US = "Show us the list: ForgeAXI signed in but could not tell which page lists the open opportunities. An admin can paste its address under Set list address.";

/** One metered AI request; null when the company's plan or allowance refuses it (the reason in `limit`). */
async function ask<T>(organizationId: string, schema: z.ZodType<T>, toolName: string, prompt: { system: string; messages: { role: "user"; content: string }[] }, limit: { reason: string }): Promise<T | null> {
  try {
    await ensureFeature(organizationId, "aiAutoDraft");
    await enforceQuota(organizationId, "aiRequestsPerMonth");
  } catch (err) {
    if (err instanceof FeatureGateError || err instanceof QuotaExceededError) {
      limit.reason = err.message;
      return null;
    }
    throw err;
  }
  const ai = await completeStructuredForTenant({
    organizationId,
    feature: "portal_read",
    schema,
    toolName,
    toolDescription: toolName === "record_portal_list" ? "Record the open opportunities on the page." : "Record which page lists the open opportunities.",
    system: prompt.system,
    messages: prompt.messages,
    maxTokens: 6000,
    temperature: 0,
    cacheSystem: true,
  }).catch(async (err) => {
    await refundQuota(organizationId, "aiRequestsPerMonth").catch(() => undefined);
    if (err instanceof QuotaExceededError) return err;
    throw err;
  });
  if (ai instanceof QuotaExceededError) {
    limit.reason = ai.message;
    return null;
  }
  if (!ai.data) {
    await refundQuota(organizationId, "aiRequestsPerMonth").catch(() => undefined);
    throw new Error("The AI's reading of the portal could not be used.");
  }
  return ai.data;
}

export async function readPortalList(input: { organizationId: string; portal: Portal; gathered: ReadGathered; jobId: string; actor: Actor; by: "person" | "schedule"; startedAt: Date }): Promise<ListReadResult> {
  const { organizationId, portal, gathered } = input;
  const stub = getAIProviderStatus().active.name === "stub";
  const limit = { reason: "" };
  let aiRequests = 0;
  let pages: PageSnapshot[] = [];
  let listFound = false;
  let status: { status?: "ready" | "needs_attention"; statusDetail?: string; listUrl?: string; dropCookies?: boolean } = {};

  if (gathered.kind === "list") {
    if (gathered.listSignIn) {
      // The kept sign-in no longer holds on the list page: drop it, sign in afresh next time.
      status = { dropCookies: true, statusDetail: "The portal asked to sign in again on its list page; the kept sign-in was dropped and the next read signs in afresh." };
    }
    pages = gathered.pages;
  } else if (gathered.kind === "explore") {
    let pick: string | null = null;
    if (stub) pick = gathered.candidates[0]?.url ?? null;
    else {
      const found = await ask(organizationId, portalListFinderSchema, "record_portal_list_page", buildPortalFinderPrompt({ portalName: portal.name, ...gathered }), limit);
      if (found) aiRequests += 1;
      pick = found ? acceptedListUrl(found.listUrl, gathered) : null;
    }
    if (pick) {
      listFound = true;
      status = { status: "ready", statusDetail: "", listUrl: pick };
      const page = gathered.candidates.find((c) => c.url === pick);
      if (page) pages = [page];
    } else if (!limit.reason) {
      status = { status: "needs_attention", statusDetail: SHOW_US };
    }
  }

  const bids: InboundBid[] = [];
  if (!stub) {
    const chunks = listChunks(pages);
    for (let i = 0; i < chunks.length && !limit.reason && bids.length < MAX_FINDS_PER_READ; i++) {
      const c = chunks[i]!;
      const read = await ask(
        organizationId,
        portalListSchema,
        "record_portal_list",
        buildPortalListPrompt({ portalName: portal.name, url: c.url, part: i + 1, parts: chunks.length, text: c.text, links: c.links }),
        limit,
      );
      if (!read) break;
      aiRequests += 1;
      bids.push(...cleanBids(read.bids));
    }
  }
  const kept = bids.slice(0, MAX_FINDS_PER_READ);
  const created = await createBidFinds({
    organizationId,
    bids: kept,
    postedAt: input.startedAt,
    origin: { source: "portal_login", portalId: portal.id },
    noticeId: (b) => portalNoticeId(portal.id, b),
    noticeType: "Portal listing",
  });

  const now = new Date();
  const detail = limit.reason ? `Not read in full: ${limit.reason}` : status.statusDetail;
  await db
    .update(organizationPortals)
    .set({
      lastReadAt: now,
      lastReadFinds: created,
      ...(status.status ? { status: status.status } : {}),
      ...(detail !== undefined ? { statusDetail: detail } : {}),
      ...(status.listUrl ? { listUrl: status.listUrl, listUrlSource: "found" as const, listUrlSetAt: now } : {}),
      ...(status.dropCookies ? { cookiesCiphertext: null, cookiesSavedAt: null } : {}),
      updatedAt: now,
    })
    .where(and(eq(organizationPortals.organizationId, organizationId), eq(organizationPortals.id, portal.id), isNull(organizationPortals.removedAt)));

  const minutes = Math.round(((now.getTime() - input.startedAt.getTime()) / 60_000) * 10) / 10;
  await recordAudit({
    organizationId,
    actor: input.actor,
    action: "portal.read",
    resourceType: "organization_portal",
    resourceId: portal.id,
    metadata: {
      jobId: input.jobId,
      by: input.by,
      pages: pages.length,
      listFound,
      listAsked: gathered.kind === "explore" && !listFound && !limit.reason,
      finds: kept.length,
      created,
      duplicates: kept.length - created,
      aiRequests,
      minutes,
      ...(limit.reason ? { limited: limit.reason } : {}),
    },
  });

  const message =
    gathered.kind === "explore" && !listFound && !limit.reason
      ? `Signed in to ${portal.name}, but its list was not found. Paste its address under Set list address.`
      : limit.reason
        ? `${portal.name} was not read in full: ${limit.reason}`
        : listFound && pages.length === 0
          ? `Found ${portal.name}'s list; it is read from the next read.`
          : `Read ${portal.name}: ${kept.length} open ${kept.length === 1 ? "opportunity" : "opportunities"}, ${created} new in Scout.`;
  return { message, finds: kept.length, created, aiRequests, pages: pages.length, listFound };
}
