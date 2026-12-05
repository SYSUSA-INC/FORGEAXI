/**
 * Settings page status helpers.
 *
 * Server-only — these functions read env vars and DB to surface what's
 * actually wired up so the Settings tabs can be honest status panels
 * instead of "Coming soon" placeholders. Env vars don't reach the
 * browser, so each detection has to run on the server and serialize
 * its result down to the client.
 */
import { emailFrom, emailFromDomain } from "@/lib/site-domain";
import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, users, type Role } from "@/db/schema";
import { getAIProviderStatus, type AIProviderStatus } from "@/lib/ai";
import { parseTranscriptionEnv } from "@/lib/transcription-config";
import { getStorageProviderStatus, uploadTransport } from "@/lib/storage";

// ────────────────────────────────────────────────────────────────────
// Members summary (Users & Roles tab)
// ────────────────────────────────────────────────────────────────────

export type MembersSummary = {
  total: number;
  byRole: Record<Role, number>;
  recent: {
    userId: string;
    name: string;
    email: string;
    role: Role;
    joinedAt: string;
  }[];
};

// Kept in sync with the role enum on the DB schema — referenced via
// type, not value, but documented here so the source of truth lives
// next to where membership status is computed.
const _ROLE_KEYS: Role[] = [
  "admin",
  "capture",
  "proposal",
  "author",
  "reviewer",
  "pricing",
  "viewer",
];

export async function getMembersSummary(
  organizationId: string,
): Promise<MembersSummary> {
  const rows = await db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      role: memberships.role,
      joinedAt: memberships.createdAt,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(
      and(
        eq(memberships.organizationId, organizationId),
        eq(memberships.status, "active"),
      ),
    );

  const byRole: Record<Role, number> = {
    admin: 0,
    capture: 0,
    proposal: 0,
    author: 0,
    reviewer: 0,
    pricing: 0,
    viewer: 0,
    partner: 0,
  };
  for (const r of rows) byRole[r.role] = (byRole[r.role] ?? 0) + 1;

  const recent = rows
    .slice()
    .sort((a, b) => b.joinedAt.getTime() - a.joinedAt.getTime())
    .slice(0, 5)
    .map((r) => ({
      userId: r.userId,
      name: r.name ?? "",
      email: r.email,
      role: r.role,
      joinedAt: r.joinedAt.toISOString(),
    }));

  return { total: rows.length, byRole, recent };
}

// ────────────────────────────────────────────────────────────────────
// Integration statuses (Integrations tab)
// ────────────────────────────────────────────────────────────────────

export type IntegrationStatus = {
  key: string;
  name: string;
  category: "data" | "ai" | "output" | "email";
  configured: boolean;
  /** Short description of what this integration powers. */
  powers: string;
  /** Specifically what's missing if not configured, or what's set if it is. */
  detail: string;
};

function envSet(name: string): boolean {
  const v = process.env[name];
  return typeof v === "string" && v.trim().length > 0;
}

export function getIntegrationStatuses(): IntegrationStatus[] {
  return [
    {
      key: "usaspending",
      name: "USAspending.gov",
      category: "data",
      configured: true,
      powers:
        "Past-performance import — pull federal contract awards by recipient name or UEI.",
      detail:
        "No credentials required (public API). Available out of the box.",
    },
    {
      key: "awards-intel",
      name: "Awards Intel (BD search)",
      category: "data",
      configured: envSet("AWARDS_INTEL_ENABLED"),
      powers:
        "BD-side awards search by NAICS / agency / keyword. Flags incumbents whose contracts end within 12 months as recompete prospects. Gives Find partners (Capture) its past performance.",
      detail: envSet("AWARDS_INTEL_ENABLED")
        ? "AWARDS_INTEL_ENABLED=1. Available at /intelligence/awards."
        : "Preview feature. Set AWARDS_INTEL_ENABLED=1 to enable /intelligence/awards. Uses the same public USAspending API (no extra credentials).",
    },
    {
      key: "anthropic",
      name: "Anthropic (Claude)",
      category: "ai",
      configured: envSet("ANTHROPIC_API_KEY"),
      powers:
        "AI section drafting, Brain extraction, vision OCR for image artifacts, opportunity briefs.",
      detail: envSet("ANTHROPIC_API_KEY")
        ? "ANTHROPIC_API_KEY is set."
        : "Set ANTHROPIC_API_KEY on Vercel. Without it, AI features run in stub mode.",
    },
    {
      key: "openai",
      name: "OpenAI Embeddings",
      category: "ai",
      configured: envSet("OPENAI_API_KEY"),
      powers:
        "Vector embeddings (text-embedding-3-small, 1536-dim) for the Knowledge Brain semantic search.",
      detail: envSet("OPENAI_API_KEY")
        ? "OPENAI_API_KEY is set."
        : "Set OPENAI_API_KEY on Vercel. Without it, search falls back to keyword-only.",
    },
    {
      // BL-FB-CHAT-VOICE — dictation fallback for browsers without the Web Speech API.
      key: "transcription",
      name: "Speech transcription",
      category: "ai",
      configured: parseTranscriptionEnv(process.env) !== null,
      powers:
        "Dictation in the section chat on browsers that cannot transcribe speech themselves (Chrome, Edge and Safari need nothing).",
      detail: (() => {
        const cfg = parseTranscriptionEnv(process.env);
        return cfg
          ? `Clips go to ${cfg.provider} (${cfg.model}).`
          : "Optional. Set TRANSCRIPTION_API_URL + TRANSCRIPTION_API_KEY (any OpenAI-compatible /audio/transcriptions endpoint), or OPENAI_API_KEY alone for OpenAI.";
      })(),
    },
    {
      key: "browserless",
      name: "Browserless",
      category: "output",
      configured: envSet("BROWSERLESS_API_KEY"),
      powers: "HTML → PDF rendering for proposal exports.",
      detail: envSet("BROWSERLESS_API_KEY")
        ? "BROWSERLESS_API_KEY is set."
        : "Set BROWSERLESS_API_KEY on Vercel. Without it, PDF export is unavailable.",
    },
    {
      key: "cloudconvert",
      name: "CloudConvert",
      category: "output",
      configured: envSet("CLOUDCONVERT_API_KEY"),
      powers:
        "DOCX → PDF conversion when proposals are rendered through a Word template.",
      detail: envSet("CLOUDCONVERT_API_KEY")
        ? "CLOUDCONVERT_API_KEY is set."
        : "Set CLOUDCONVERT_API_KEY on Vercel. Without it, DOCX-template PDFs are unavailable.",
    },
    {
      // BL-STAB-2 — every upload lands here; browsers send files straight to R2.
      key: "storage",
      name: "File storage (Cloudflare R2)",
      category: "output",
      configured: getStorageProviderStatus().active.name === "r2",
      powers:
        "Every uploaded file (solicitations, documents, templates, knowledge) and every rendered export. Browsers upload straight to storage.",
      detail:
        getStorageProviderStatus().active.name === "r2"
          ? `R2 is set (transport ${uploadTransport()}). Browser uploads also need the bucket's CORS rule; a platform admin can check it on Operations → Background jobs → File storage.`
          : "Set R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY on Vercel. Without them files are kept in memory: lost on redeploy and limited to about 4 MB per upload.",
    },
    {
      key: "resend",
      name: "Resend",
      category: "email",
      configured: envSet("RESEND_API_KEY"),
      powers:
        "Outbound mail: invitations, password resets, opportunity review requests.",
      detail: envSet("RESEND_API_KEY")
        ? `RESEND_API_KEY is set. From: ${emailFrom()} (the domain ${emailFromDomain()} must be verified in Resend, or every email is refused).`
        : "Set RESEND_API_KEY on Vercel. Without it, emails are logged but not sent.",
    },
  ];
}

// ────────────────────────────────────────────────────────────────────
// AI Engine status (AI Engine tab)
// ────────────────────────────────────────────────────────────────────

export type AIFeatureStatus = {
  key: string;
  name: string;
  /** Human-readable description of what this feature does. */
  description: string;
  /** True when the underlying provider is configured for live operation. */
  live: boolean;
  /** Why it's live or stubbed. */
  detail: string;
};

export type AIEngineStatus = {
  active: AIProviderStatus;
  providers: AIProviderStatus[];
  /** BL-AIX Phase 1f — where a call goes when the active provider is down. */
  fallback: AIProviderStatus | null;
  defaultModel: string;
  embeddingsConfigured: boolean;
  features: AIFeatureStatus[];
};

export function getAIEngineStatus(): AIEngineStatus {
  const { active, all, fallback } = getAIProviderStatus();
  const anthropicLive = all.find((p) => p.name === "anthropic")?.configured === true;
  const embeddingsLive = envSet("OPENAI_API_KEY");
  const visionLive = anthropicLive; // vision is Anthropic-only
  const aiLive = active.configured && active.name !== "stub";

  return {
    active,
    providers: all,
    fallback,
    defaultModel: process.env.AI_DEFAULT_MODEL ?? "claude-sonnet-4-6",
    embeddingsConfigured: embeddingsLive,
    features: [
      {
        key: "section_drafter",
        name: "Section drafting",
        description:
          "Generate technical, management, and past-performance section drafts from solicitation requirements + Brain context.",
        live: aiLive,
        detail: aiLive
          ? `Live via ${active.name}.`
          : "Stub mode — set the active provider's env vars to go live.",
      },
      {
        key: "brain_extraction",
        name: "Brain extraction (10c)",
        description:
          "Mines structured knowledge_entry candidates from uploaded artifacts (proposals, RFPs, debriefs).",
        live: aiLive,
        detail: aiLive
          ? `Live via ${active.name}.`
          : "Stub returns one placeholder candidate per artifact.",
      },
      {
        key: "embeddings",
        name: "Semantic search (10d)",
        description:
          "pgvector-backed similarity search over the corpus and curated knowledge entries.",
        live: embeddingsLive,
        detail: embeddingsLive
          ? "OpenAI text-embedding-3-small (1536-dim)."
          : "Stub returns deterministic mock vectors. Set OPENAI_API_KEY to go live.",
      },
      {
        key: "brain_suggest",
        name: "Brain Suggest in editor (10e)",
        description:
          "Real-time suggestions inside the section editor pulling from the Brain.",
        live: aiLive && embeddingsLive,
        detail:
          aiLive && embeddingsLive
            ? "Live."
            : !embeddingsLive
              ? "Needs OPENAI_API_KEY for embeddings."
              : "Needs an active AI provider.",
      },
      {
        key: "vision_ocr",
        name: "Image OCR (10g)",
        description:
          "Claude vision transcribes JPG/PNG/WebP/GIF artifacts into raw_text.",
        live: visionLive,
        detail: visionLive
          ? "Live via Anthropic vision."
          : "Anthropic-only. Set ANTHROPIC_API_KEY.",
      },
      {
        key: "opportunity_brief",
        name: "Opportunity briefs (6d)",
        description:
          "Per-opportunity AI summary on the opportunity detail page.",
        live: aiLive,
        detail: aiLive
          ? `Live via ${active.name}.`
          : "Stub returns a deterministic placeholder.",
      },
      {
        key: "intake_extraction",
        name: "Solicitation intake (8)",
        description:
          "AI extracts agency / NAICS / due date / requirements from uploaded RFPs.",
        live: aiLive,
        detail: aiLive
          ? `Live via ${active.name}.`
          : "Stub mode — manual entry only.",
      },
    ],
  };
}
