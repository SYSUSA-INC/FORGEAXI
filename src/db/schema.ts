import type { PartnerAnswer, PartnerAnswersEnteredBy, PartnerCertifications } from "@/lib/partner-invite-logic";
import type { CapabilityAnswer, CapabilityQuestion, CapabilitySuggestion } from "@/lib/capability-matrix-types";
import type { ComplianceAnswer, ComplianceFinalAnswer, ComplianceItem as OpportunityComplianceItem, ComplianceSuggestion } from "@/lib/compliance-matrix-types";
import type { CompanyModelBody, CompanyModelSources } from "@/lib/company-model";
import type { LessonAppliesTo } from "@/lib/lessons";
import type { ManualScores } from "@/lib/evaluation-auto";
import {
  bigint,
  boolean,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
  type AnyPgColumn,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// Drizzle ships no first-class bytea — BL-9's yjs_doc.state column
// holds Y.encodeStateAsUpdate() binary blobs that are written by the
// Hocuspocus service. Reads from the Next app surface as Uint8Array.
const bytea = customType<{ data: Uint8Array; default: false }>({
  dataType() {
    return "bytea";
  },
});

export const roleEnum = pgEnum("role", [
  "admin",
  "capture",
  "proposal",
  "author",
  "reviewer",
  "pricing",
  "viewer",
  // BL-ACCESS-REQUEST phase 3a (drizzle/0202) — a partner company's person in the
  // customer's environment: refused by every existing gate, admitted only to the
  // Partner workspace for the opportunities granted in `opportunity_partner_member`.
  "partner",
]);

export const membershipStatusEnum = pgEnum("membership_status", [
  "active",
  "disabled",
]);

export const opportunityStageEnum = pgEnum("opportunity_stage", [
  "identified",
  "sources_sought",
  "qualification",
  "capture",
  "pre_proposal",
  "writing",
  "submitted",
  "won",
  "lost",
  "no_bid",
]);

export const users = pgTable("user", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").notNull().unique(),
  emailVerified: timestamp("emailVerified", { mode: "date" }),
  image: text("image"),
  passwordHash: text("password_hash"),
  isSuperadmin: boolean("is_superadmin").notNull().default(false),
  disabledAt: timestamp("disabled_at"),
  /** BL-STAB-8b-3 — a change of address waiting for the new inbox's click (24 hours). */
  pendingEmail: text("pending_email"),
  pendingEmailAt: timestamp("pending_email_at"),
  /** BL-STAB-8a — set at the first confirmed factor; cleared when the last is removed or reset. */
  mfaEnrolledAt: timestamp("mfa_enrolled_at"),
  /** BL-STAB-8a — bumped to end every open session of this user (8a-2 reads it). */
  sessionVersion: integer("session_version").notNull().default(1),
  mfaResetAt: timestamp("mfa_reset_at"),
  /** BL-STAB-8a-2 — the server-side mark that the pending session `pid` passed the second step. */
  mfaPassPid: text("mfa_pass_pid"),
  mfaPassAt: timestamp("mfa_pass_at"),
  /** BL-STAB-8a-3 — the one open passkey challenge, good for five minutes. */
  webauthnChallenge: text("webauthn_challenge"),
  webauthnChallengeAt: timestamp("webauthn_challenge_at"),
  /** BL-MFA-RECOVERY — the emailed single-use recovery link: its SHA-256, when it expires, when the last was sent. */
  mfaRecoveryTokenHash: text("mfa_recovery_token_hash"),
  mfaRecoveryExpiresAt: timestamp("mfa_recovery_expires_at"),
  mfaRecoverySentAt: timestamp("mfa_recovery_sent_at"),
  /** BL-STAB-8c (drizzle/0229) — the verified mobile phone (E.164), and the one open verification: the number waiting, its code's SHA-256 and expiry. */
  phone: text("phone"),
  phoneVerifiedAt: timestamp("phone_verified_at", { withTimezone: true }),
  pendingPhone: text("pending_phone"),
  phoneCodeHash: text("phone_code_hash"),
  phoneCodeExpiresAt: timestamp("phone_code_expires_at", { withTimezone: true }),
  /** BL-ACCESS-REQUEST phase 1 — the environment last chosen on the picker; only marks it "Last used". */
  lastOrganizationId: uuid("last_organization_id").references((): AnyPgColumn => organizations.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/**
 * BL-STAB-8a-1 — a user's second factors: an authenticator app (the TOTP
 * secret encrypted with the secret box, purpose `mfa_totp`, the user id as
 * context) or, from 8a-3, a passkey. Unconfirmed rows are enrolments in
 * progress and count for nothing.
 */
export const userMfaFactors = pgTable(
  "user_mfa_factor",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** totp | passkey */
    kind: text("kind").notNull().default("totp"),
    label: text("label").notNull().default(""),
    secretCiphertext: text("secret_ciphertext"),
    secretKeyId: text("secret_key_id").notNull().default(""),
    /** The last accepted TOTP time step, so a code is never accepted twice. */
    lastUsedStep: integer("last_used_step"),
    /** Passkeys (8a-3). */
    credentialId: text("credential_id"),
    publicKey: text("public_key"),
    counter: integer("counter").notNull().default(0),
    transports: jsonb("transports").$type<string[]>().notNull().default([]),
    /** BL-MFA-RECOVERY — the domain the passkey was made on (it works only there); null for older ones. */
    rpId: text("rp_id"),
    confirmedAt: timestamp("confirmed_at"),
    lastUsedAt: timestamp("last_used_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    userIdx: index("user_mfa_factor_user_idx").on(t.userId),
  }),
);

/** BL-STAB-8a-1 — single-use recovery codes, stored as hashes, ten per batch. */
export const userRecoveryCodes = pgTable(
  "user_recovery_code",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull(),
    usedAt: timestamp("used_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    userIdx: index("user_recovery_code_user_idx").on(t.userId),
  }),
);

export const accounts = pgTable(
  "account",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => ({
    compoundKey: primaryKey({
      columns: [account.provider, account.providerAccountId],
    }),
  }),
);

export const sessions = pgTable("session", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verificationToken",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
    // BL-STAB-8b-1 — set once the link went out by email: a link that
    // travelled through the inbox proves the address, a copied one does not.
    sentByEmail: boolean("sent_by_email").notNull().default(false),
  },
  (vt) => ({
    compoundKey: primaryKey({ columns: [vt.identifier, vt.token] }),
  }),
);

export const organizations = pgTable("organization", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: varchar("slug", { length: 64 }).notNull().unique(),
  website: text("website").notNull().default(""),

  contactName: text("contact_name").notNull().default(""),
  contactTitle: text("contact_title").notNull().default(""),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),

  addressLine1: text("address_line1").notNull().default(""),
  addressLine2: text("address_line2").notNull().default(""),
  city: text("city").notNull().default(""),
  state: text("state").notNull().default(""),
  zip: text("zip").notNull().default(""),
  country: text("country").notNull().default("USA"),

  uei: text("uei").notNull().default(""),
  cageCode: text("cage_code").notNull().default(""),
  dunsNumber: text("duns_number").notNull().default(""),

  companySecurityLevel: text("company_security_level").notNull().default("None"),
  employeeSecurityLevel: text("employee_security_level").notNull().default("None"),
  dcaaCompliant: boolean("dcaa_compliant").notNull().default(false),

  primaryNaics: text("primary_naics").notNull().default(""),
  naicsList: text("naics_list")
    .array()
    .notNull()
    .default(sql`ARRAY[]::text[]`),
  pscCodes: text("psc_codes")
    .array()
    .notNull()
    .default(sql`ARRAY[]::text[]`),

  socioEconomic: jsonb("socio_economic")
    .$type<{
      sba8a: boolean;
      smallBusiness: boolean;
      sdb: boolean;
      wosb: boolean;
      sdvosb: boolean;
      hubzone: boolean;
    }>()
    .notNull()
    .default({
      sba8a: false,
      smallBusiness: false,
      sdb: false,
      wosb: false,
      sdvosb: false,
      hubzone: false,
    }),

  contractingVehicles: jsonb("contracting_vehicles")
    .$type<
      {
        id: string;
        name: string;
        category: "civilian" | "dow";
        isCustom: boolean;
      }[]
    >()
    .notNull()
    .default(sql`'[]'::jsonb`),

  pastPerformance: jsonb("past_performance")
    .$type<
      {
        id: string;
        customer: string;
        contract: string;
        value: string;
        periodStart: string;
        periodEnd: string;
        description: string;
      }[]
    >()
    .notNull()
    .default(sql`'[]'::jsonb`),

  // BL-STAB-14b item 6 (drizzle/0222): no longer read or written. The one
  // keyword list is scout_profile.keywords; 0222 copied these words there once.
  searchKeywords: text("search_keywords")
    .array()
    .notNull()
    .default(sql`ARRAY[]::text[]`),

  syncSource: text("sync_source").notNull().default("none"),
  lastSyncedAt: timestamp("last_synced_at"),

  disabledAt: timestamp("disabled_at"),

  // BL-15 Phase B-2 — pointer to the tenant's primary admin. Nullable
  // because an org could in theory have no admins (after disabling
  // the last one). Used by the SuperAdmin transfer-ownership flow.
  primaryAdminUserId: text("primary_admin_user_id").references(
    () => users.id,
    { onDelete: "set null" },
  ),

  // BL-12c — per-tenant audit-log retention window. Daily cron at
  // /api/cron/prune-audit-logs deletes rows older than this. Bounded
  // 90–3650 days at the action layer; the DB column is wider so
  // operators can adjust the floor without a migration if needed.
  auditRetentionDays: integer("audit_retention_days").notNull().default(365),

  // BL-ITAR-TAG — when true, every new member invitation requires
  // an admin-attested "this user is a US person" checkbox. Existing
  // memberships are grandfathered (the gate fires only on new
  // invites). Future: GovCloud-only enforcement when the gov tier
  // lifts.
  itarRestricted: boolean("itar_restricted").notNull().default(false),

  // BL-FB-GEN-VOICE Slice 2 — team-wide writing rules (drizzle/0101) the
  // drafter and chat receive for every section, under any author's own
  // voice. Edited by tenant admins under Settings → House style.
  houseStyle: text("house_style").notNull().default(""),
  // Slice 3 (drizzle/0110) — extra rules for one volume (section kind),
  // on top of houseStyle: { "<kind>": "<rules>" }.
  houseStyleByVolume: jsonb("house_style_by_volume").$type<Record<string, string>>().notNull().default({}),

  // BL-FB-X-COLOR-TEAM Slice 3 — reminder cadence for review rounds
  // (drizzle/0104): days before the due date reviewers without a verdict
  // are first reminded (0 = on the day), and every how many days again
  // while the round is overdue (0 = once only).
  reviewReminderDaysBefore: integer("review_reminder_days_before").notNull().default(1),
  reviewReminderRepeatDays: integer("review_reminder_repeat_days").notNull().default(0),

  // BL-AUTH-DOMAIN — the email domains this tenant owns (drizzle/0083).
  // By default a person may only join the tenant that owns their
  // domain; an invite from any other domain is held until a platform
  // superadmin approves it. Backfilled from active admins' emails;
  // edited by a platform superadmin on the tenant detail page. Never a
  // public mailbox provider.
  emailDomains: text("email_domains")
    .array()
    .notNull()
    .default(sql`ARRAY[]::text[]`),
  // BL-AUTH-DOMAIN — external domains a platform superadmin has approved
  // for this tenant (e.g. a teaming partner). Invites from these domains
  // need no per-invite approval. Only a superadmin edits this list.
  approvedExternalDomains: text("approved_external_domains")
    .array()
    .notNull()
    .default(sql`ARRAY[]::text[]`),

  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  // drizzle/0083 — `email_domains @> ARRAY[domain]` lookups.
  emailDomainsGinIdx: index("organization_email_domains_gin_idx").using("gin", t.emailDomains),
}));

export const memberships = pgTable(
  "membership",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    role: roleEnum("role").notNull().default("viewer"),
    status: membershipStatusEnum("status").notNull().default("active"),
    title: text("title"),
    // BL-ITAR-TAG — captured at consume time from the source allowlist
    // row. Pre-ITAR memberships have these set to false / null
    // (grandfathered). New memberships joining an ITAR-restricted org
    // always have `usPersonAttested = true`.
    usPersonAttested: boolean("us_person_attested").notNull().default(false),
    usPersonAttestedAt: timestamp("us_person_attested_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (m) => ({
    pk: primaryKey({ columns: [m.userId, m.organizationId] }),
    // BL-TENANT-AUDIT 2026-09 — leading org index (drizzle/0077).
    organizationIdIdx: index("membership_organization_id_idx").on(m.organizationId, m.status),
  }),
);

export const allowlist = pgTable("allowlist", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  role: roleEnum("role").notNull().default("viewer"),
  title: text("title"),
  invitedByUserId: text("invited_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  invitedAt: timestamp("invited_at").notNull().defaultNow(),
  consumedAt: timestamp("consumed_at"),
  revoked: boolean("revoked").notNull().default(false),
  // BL-ITAR-TAG — admin attestation that the invitee is a US person.
  // Required only when the inviting org is `itar_restricted = true`.
  // Copied onto the membership row on consume so per-member queries
  // don't need to join through this (eventually expired) row.
  usPersonAttested: boolean("us_person_attested").notNull().default(false),
  usPersonAttestedAt: timestamp("us_person_attested_at"),
  // BL-AUTH-DOMAIN (drizzle/0083) — set when the invitee's email domain
  // is neither owned by nor approved for the target tenant. Such an
  // invite has no usable link until a platform superadmin stamps
  // `platform_approved_at` (a superadmin issuing the invite stamps it at
  // once). `home_organization_id` records which tenant owns the
  // invitee's domain, if any, for the approver's context only.
  crossDomain: boolean("cross_domain").notNull().default(false),
  homeOrganizationId: uuid("home_organization_id"),
  platformApprovedAt: timestamp("platform_approved_at"),
  platformApprovedByUserId: text("platform_approved_by_user_id"),
}, (t) => ({
  // BL-TENANT-AUDIT 2026-09 — leading org index (drizzle/0077).
  organizationIdIdx: index("allowlist_organization_id_idx").on(t.organizationId),
  // drizzle/0083 — "which of my people were invited elsewhere".
  homeOrganizationIdIdx: index("allowlist_home_organization_id_idx").on(t.homeOrganizationId),
}));

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Organization = typeof organizations.$inferSelect;
export type NewOrganization = typeof organizations.$inferInsert;
export type Membership = typeof memberships.$inferSelect;
export type NewMembership = typeof memberships.$inferInsert;
export type Allowlist = typeof allowlist.$inferSelect;
export type NewAllowlist = typeof allowlist.$inferInsert;
export type Role = (typeof roleEnum.enumValues)[number];
export type MembershipStatus = (typeof membershipStatusEnum.enumValues)[number];

export const opportunities = pgTable("opportunity", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  agency: text("agency").notNull().default(""),
  office: text("office").notNull().default(""),
  stage: opportunityStageEnum("stage").notNull().default("identified"),
  solicitationNumber: text("solicitation_number").notNull().default(""),
  noticeId: text("notice_id").notNull().default(""),
  // BL-OPP-SOURCE (drizzle/0155) — where it came from (src/lib/opportunity-source.ts) and a link back.
  source: text("source").notNull().default("manual"),
  sourceUrl: text("source_url").notNull().default(""),
  valueLow: text("value_low").notNull().default(""),
  valueHigh: text("value_high").notNull().default(""),
  releaseDate: timestamp("release_date", { mode: "date" }),
  responseDueDate: timestamp("response_due_date", { mode: "date" }),
  awardDate: timestamp("award_date", { mode: "date" }),
  naicsCode: text("naics_code").notNull().default(""),
  pscCode: text("psc_code").notNull().default(""),
  setAside: text("set_aside").notNull().default(""),
  contractType: text("contract_type").notNull().default(""),
  placeOfPerformance: text("place_of_performance").notNull().default(""),
  incumbent: text("incumbent").notNull().default(""),
  description: text("description").notNull().default(""),
  pWin: integer("p_win").notNull().default(0),
  // BL-WIN-MAP (drizzle/0204) — the market (src/lib/opportunity-market.ts MARKETS) and US
  // state; '' until set, and then the screens show the guess.
  market: text("market").notNull().default(""),
  marketState: text("market_state").notNull().default(""),
  // BL-NAV-LIFECYCLE 6b (drizzle/0178) — the opportunity's own address on the inbound domain
  // ("sub-" and ten random characters), made the first time a submission is sent from FORGE.
  deliveryLocalPart: text("delivery_local_part"),
  // BL-SCOUT-AMEND — the amendment watch (drizzle/0145): attachment links
  // and notices already filed, and when SAM.gov was last checked / tried.
  samWatchSeenLinks: jsonb("sam_watch_seen_links").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  samWatchNoticeIds: jsonb("sam_watch_notice_ids").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  samWatchCheckedAt: timestamp("sam_watch_checked_at", { withTimezone: true }),
  samWatchAttemptedAt: timestamp("sam_watch_attempted_at", { withTimezone: true }),
  ownerUserId: text("owner_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdByUserId: text("created_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  organizationIdIdx: index("opportunity_organization_id_idx").on(t.organizationId),
  deliveryLocalPartIdx: uniqueIndex("opportunity_delivery_local_part_idx").on(t.deliveryLocalPart),
}));

export type Opportunity = typeof opportunities.$inferSelect;
export type NewOpportunity = typeof opportunities.$inferInsert;
export type OpportunityStage = (typeof opportunityStageEnum.enumValues)[number];

export const opportunityActivityKindEnum = pgEnum("opportunity_activity_kind", [
  "note",
  "meeting",
  "action",
  "stage_change",
  "gate_decision",
  "evaluation_update",
  "competitor_update",
  "owner_change",
  // BL-NAV-LIFECYCLE 6a — a proposal submission recorded on the Deliver tab (drizzle/0177).
  "submission",
  // BL-NAV-LIFECYCLE 6c — a reply to a submission, filed from the opportunity's address (drizzle/0179).
  "correspondence",
]);

// BL-TENANT-AUDIT part 2d-1 (drizzle/0208): `organization_id` on the
// opportunity's three child tables, backfilled; a trigger fills it from the
// opportunity when an insert omits it and refuses another company's.
export const opportunityActivities = pgTable(
  "opportunity_activity",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    kind: opportunityActivityKindEnum("kind").notNull().default("note"),
    title: text("title").notNull().default(""),
    body: text("body").notNull().default(""),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    orgOpportunityIdx: index("opportunity_activity_org_opportunity_idx").on(t.organizationId, t.opportunityId),
  }),
);

export const opportunityReviewRecommendationEnum = pgEnum(
  "opportunity_review_recommendation",
  ["pending", "bid", "no_bid", "more_info"],
);

/**
 * Quick-action review request — capture manager sends an opportunity
 * to a teammate (or external email) for a Bid / No-bid / More-info
 * recommendation. The token-authed magic link works without a login
 * so external reviewers can answer too.
 */
export const opportunityReviewRequests = pgTable(
  "opportunity_review_request",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    senderUserId: text("sender_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    // Set when reviewer is an in-platform user. Nullable for external.
    reviewerUserId: text("reviewer_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    // Always populated — used for both in-platform and external addressing.
    reviewerEmail: text("reviewer_email").notNull(),
    reviewerName: text("reviewer_name").notNull().default(""),
    // The sha-256 (hex) of the link's random token; the raw token is only
    // in the emailed link (BL-TENANT-AUDIT part 2a-2, migration 0206).
    token: text("token").notNull().unique(),
    note: text("note").notNull().default(""),
    expiresAt: timestamp("expires_at").notNull(),
    completedAt: timestamp("completed_at"),
    recommendation: opportunityReviewRecommendationEnum("recommendation")
      .notNull()
      .default("pending"),
    comment: text("comment").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    // BL-TENANT-AUDIT 2026-09 — leading org index (drizzle/0077).
    organizationIdIdx: index("opportunity_review_request_organization_id_idx").on(t.organizationId, t.opportunityId),
  }),
);

export type OpportunityReviewRequest =
  typeof opportunityReviewRequests.$inferSelect;
export type NewOpportunityReviewRequest =
  typeof opportunityReviewRequests.$inferInsert;
export type OpportunityReviewRecommendation =
  (typeof opportunityReviewRecommendationEnum.enumValues)[number];

export const opportunityCompetitors = pgTable(
  "opportunity_competitor",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    isIncumbent: boolean("is_incumbent").notNull().default(false),
    pastPerformance: text("past_performance").notNull().default(""),
    strengths: text("strengths").notNull().default(""),
    weaknesses: text("weaknesses").notNull().default(""),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    orgOpportunityIdx: index("opportunity_competitor_org_opportunity_idx").on(t.organizationId, t.opportunityId),
  }),
);

export const opportunityEvaluations = pgTable(
  "opportunity_evaluation",
  {
    opportunityId: uuid("opportunity_id")
      .primaryKey()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    strategicFit: integer("strategic_fit").notNull().default(0),
    customerRelationship: integer("customer_relationship").notNull().default(0),
    competitivePosture: integer("competitive_posture").notNull().default(0),
    resourceAvailability: integer("resource_availability").notNull().default(0),
    financialAttractiveness: integer("financial_attractiveness").notNull().default(0),
    rationale: text("rationale").notNull().default(""),
    // BL-EVAL-AUTO — the scores set by hand against their calculated value, each with why (convention 16).
    manualScores: jsonb("manual_scores").$type<ManualScores>().notNull().default({}),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    orgOpportunityIdx: index("opportunity_evaluation_org_opportunity_idx").on(t.organizationId, t.opportunityId),
  }),
);

// BL-CAP-MATRIX — the capability matrix as a questionnaire: FORGE drafts
// the questions from the opportunity's parsed solicitation(s); a person
// reviews and answers them. One row per opportunity. `questions` and
// `answers` are JSON (see src/lib/capability-matrix-types.ts); `parseVersion`
// names the requirement set the questions came from, so a re-parse offers a
// rebuild without losing answers to unchanged questions.
export const opportunityCapabilityMatrices = pgTable(
  "opportunity_capability_matrix",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    parseVersion: text("parse_version").notNull().default(""),
    questions: jsonb("questions").$type<CapabilityQuestion[]>().notNull().default([]),
    answers: jsonb("answers").$type<Record<string, CapabilityAnswer>>().notNull().default({}),
    // Phase C — FORGE's suggested answers, keyed by question id; never read by coverage or PWin.
    suggestions: jsonb("suggestions").$type<Record<string, CapabilitySuggestion>>().notNull().default({}),
    // BL-STAB-13d — the Comments column: one note per row, by question id. Ours; never sent to a partner.
    rowComments: jsonb("row_comments").$type<Record<string, string>>().notNull().default({}),
    builtByUserId: text("built_by_user_id").references(() => users.id, { onDelete: "set null" }),
    builtAt: timestamp("built_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    organizationIdIdx: index("opportunity_capability_matrix_org_idx").on(t.organizationId),
    opportunityUidx: uniqueIndex("opportunity_capability_matrix_opp_uidx").on(t.opportunityId),
  }),
);
export type OpportunityCapabilityMatrix = typeof opportunityCapabilityMatrices.$inferSelect;

/**
 * BL-COMPLIANCE-OPP — the opportunity's compliance matrix (drizzle/0230):
 * what the submission must contain or obey to be accepted. One row per
 * opportunity, built by the same AI run as the capability matrix.
 * `answers` are given before the decision (Can meet / Cannot meet /
 * N/A), `final_answers` at red review (Met / Not met); a suggestion
 * never counts until a person confirms it.
 */
export const opportunityComplianceMatrices = pgTable(
  "opportunity_compliance_matrix",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    parseVersion: text("parse_version").notNull().default(""),
    items: jsonb("items").$type<OpportunityComplianceItem[]>().notNull().default([]),
    answers: jsonb("answers").$type<Record<string, ComplianceAnswer>>().notNull().default({}),
    suggestions: jsonb("suggestions").$type<Record<string, ComplianceSuggestion>>().notNull().default({}),
    finalAnswers: jsonb("final_answers").$type<Record<string, ComplianceFinalAnswer>>().notNull().default({}),
    rowComments: jsonb("row_comments").$type<Record<string, string>>().notNull().default({}),
    builtByUserId: text("built_by_user_id").references(() => users.id, { onDelete: "set null" }),
    builtAt: timestamp("built_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    organizationIdIdx: index("opportunity_compliance_matrix_org_idx").on(t.organizationId),
    opportunityUidx: uniqueIndex("opportunity_compliance_matrix_opp_uidx").on(t.opportunityId),
  }),
);
export type OpportunityComplianceMatrix = typeof opportunityComplianceMatrices.$inferSelect;

/**
 * BL-COMPANY-MODEL — FORGE's own account of what the company does
 * (drizzle/0137). One row per organization: the draft FORGE wrote (or a
 * person edited) and the approved body readers use. Every approval also
 * appends an `organization_model_version` row. A draft never counts.
 */
export const organizationModels = pgTable(
  "organization_model",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    draft: jsonb("draft").$type<CompanyModelBody | null>(),
    draftSources: jsonb("draft_sources").$type<CompanyModelSources | null>(),
    draftGeneratedAt: timestamp("draft_generated_at"),
    draftModel: text("draft_model").notNull().default(""),
    draftPromptVersion: text("draft_prompt_version").notNull().default(""),
    draftEditedByUserId: text("draft_edited_by_user_id").references(() => users.id, { onDelete: "set null" }),
    approved: jsonb("approved").$type<CompanyModelBody | null>(),
    approvedSources: jsonb("approved_sources").$type<CompanyModelSources | null>(),
    approvedVersion: integer("approved_version").notNull().default(0),
    approvedByUserId: text("approved_by_user_id").references(() => users.id, { onDelete: "set null" }),
    approvedAt: timestamp("approved_at"),
    // Phase 1b fills this: what changed since the approval.
    staleReasons: jsonb("stale_reasons").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("organization_model_org_idx").on(t.organizationId),
    orgUq: uniqueIndex("organization_model_org_uidx").on(t.organizationId),
  }),
);

export type OrganizationModel = typeof organizationModels.$inferSelect;

export const organizationModelVersions = pgTable(
  "organization_model_version",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    body: jsonb("body").$type<CompanyModelBody>().notNull(),
    sources: jsonb("sources").$type<CompanyModelSources | null>(),
    approvedByUserId: text("approved_by_user_id").references(() => users.id, { onDelete: "set null" }),
    approvedAt: timestamp("approved_at").notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("organization_model_version_org_idx").on(t.organizationId),
    orgVersionUq: uniqueIndex("organization_model_version_org_version_uidx").on(t.organizationId, t.version),
  }),
);

/**
 * BL-LESSONS-LOOP — a lesson from a decided bid (drizzle/0138). FORGE
 * drafts them as `proposed`; a Capture or Admin user confirms, edits or
 * retires each. Only `confirmed` lessons are read by anything (phase 4b).
 */
export const opportunityLessons = pgTable(
  "opportunity_lesson",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    proposalId: uuid("proposal_id").references(() => proposals.id, { onDelete: "set null" }),
    /** outcome | debrief | winner_analysis | review | questionnaire | manual */
    source: text("source").notNull().default("manual"),
    /** do | avoid | watch */
    kind: text("kind").notNull().default("do"),
    text: text("text").notNull().default(""),
    appliesTo: jsonb("applies_to").$type<LessonAppliesTo>().notNull().default({ agencies: [], naicsCodes: [], sectionKinds: [], capabilities: [] }),
    evidence: jsonb("evidence").$type<string[]>().notNull().default([]),
    /** proposed | confirmed | retired */
    status: text("status").notNull().default("proposed"),
    confirmedByUserId: text("confirmed_by_user_id").references(() => users.id, { onDelete: "set null" }),
    confirmedAt: timestamp("confirmed_at"),
    createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    appliedCount: integer("applied_count").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("opportunity_lesson_org_idx").on(t.organizationId),
    orgOppIdx: index("opportunity_lesson_org_opp_idx").on(t.organizationId, t.opportunityId),
    orgStatusIdx: index("opportunity_lesson_org_status_idx").on(t.organizationId, t.status),
  }),
);

export type OpportunityLesson = typeof opportunityLessons.$inferSelect;

/** Where a confirmed lesson was applied, and how that bid ended (phases 4b and 4c). */
export const opportunityLessonApplications = pgTable(
  "opportunity_lesson_application",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    lessonId: uuid("lesson_id")
      .notNull()
      .references(() => opportunityLessons.id, { onDelete: "cascade" }),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    sectionId: uuid("section_id").references(() => proposalSections.id, { onDelete: "set null" }),
    appliedByUserId: text("applied_by_user_id").references(() => users.id, { onDelete: "set null" }),
    appliedAt: timestamp("applied_at").notNull().defaultNow(),
    /** won | lost | null until the proposal is decided. */
    outcomeType: text("outcome_type"),
  },
  (t) => ({
    orgIdx: index("opportunity_lesson_application_org_idx").on(t.organizationId),
    lessonIdx: index("opportunity_lesson_application_lesson_idx").on(t.lessonId),
  }),
);

/**
 * BL-NEXT-ACTION phase 5a — the next action FORGE proposes for a pursuit,
 * one open row per opportunity and kind, written by the rules in
 * `src/lib/next-actions.ts` and closed by them or by a person.
 */
export const opportunityNextActions = pgTable(
  "opportunity_next_action",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    proposalId: uuid("proposal_id").references(() => proposals.id, { onDelete: "set null" }),
    /** One of NEXT_ACTION_KINDS. */
    kind: text("kind").notNull(),
    /** The rule that proposed it (the kind, today). */
    rule: text("rule").notNull().default(""),
    title: text("title").notNull().default(""),
    reason: text("reason").notNull().default(""),
    href: text("href").notNull().default(""),
    /** now | this_week | later */
    priority: text("priority").notNull().default("this_week"),
    dueBy: timestamp("due_by", { mode: "date" }),
    /** The opportunity stage when proposed; a dismissal lifts when it changes. */
    stage: text("stage").notNull().default(""),
    evidence: jsonb("evidence").$type<string[]>().notNull().default([]),
    /** proposed | prepared | done | dismissed | superseded */
    status: text("status").notNull().default("proposed"),
    /** What FORGE did ahead (phase 5c). */
    prepared: jsonb("prepared").$type<Record<string, unknown> | null>(),
    decidedByUserId: text("decided_by_user_id").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at"),
    snoozedUntil: timestamp("snoozed_until"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("opportunity_next_action_org_idx").on(t.organizationId),
    orgOppIdx: index("opportunity_next_action_org_opp_idx").on(t.organizationId, t.opportunityId),
    orgStatusIdx: index("opportunity_next_action_org_status_idx").on(t.organizationId, t.status),
  }),
);

export type OpportunityNextAction = typeof opportunityNextActions.$inferSelect;

export type OpportunityActivity = typeof opportunityActivities.$inferSelect;
export type NewOpportunityActivity = typeof opportunityActivities.$inferInsert;
export type OpportunityActivityKind =
  (typeof opportunityActivityKindEnum.enumValues)[number];
export type OpportunityCompetitor = typeof opportunityCompetitors.$inferSelect;
export type NewOpportunityCompetitor = typeof opportunityCompetitors.$inferInsert;
export type OpportunityEvaluation = typeof opportunityEvaluations.$inferSelect;
export type NewOpportunityEvaluation = typeof opportunityEvaluations.$inferInsert;

export const proposalStageEnum = pgEnum("proposal_stage", [
  "draft",
  "pink_team",
  "red_team",
  "gold_team",
  "white_gloves",
  "submitted",
  "awarded",
  "lost",
  "no_bid",
  "archived",
]);

export const proposalSectionKindEnum = pgEnum("proposal_section_kind", [
  "executive_summary",
  "technical",
  "management",
  "past_performance",
  "pricing",
  "compliance",
]);

export const proposalSectionStatusEnum = pgEnum("proposal_section_status", [
  "not_started",
  "in_progress",
  "draft_complete",
  "in_review",
  "approved",
]);

/**
 * BL-AIP-5b — the outline the AI built from the solicitation's Section L
 * and what of it was applied to the proposal (migration 0086).
 */
export type ProposalBootstrapRecord = {
  promptVersion: string;
  generatedAt: string;
  stubbed: boolean;
  sections: {
    title: string;
    kind: ProposalSectionKind;
    pageLimit: number | null;
    instructions: string;
    sourceRef: string;
  }[];
  dueDate: string | null;
  proposedThemes: { title: string; statement: string; rationale: string }[];
  notes: string;
  applied: {
    mode: "create" | "rebuild";
    sectionsInserted: number;
    sectionsUpdated: number;
    sectionsRemoved: number;
    sectionsKept: number;
    themesSeeded: boolean;
    dueDateSet: boolean;
  };
};

export const proposals = pgTable("proposal", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  opportunityId: uuid("opportunity_id")
    .notNull()
    .references(() => opportunities.id, { onDelete: "cascade" }),
  templateId: uuid("template_id").references((): AnyPgColumn => proposalTemplates.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  stage: proposalStageEnum("stage").notNull().default("draft"),
  submittedAt: timestamp("submitted_at", { mode: "date" }),
  proposalManagerUserId: text("proposal_manager_user_id").references(
    () => users.id,
    { onDelete: "set null" },
  ),
  captureManagerUserId: text("capture_manager_user_id").references(
    () => users.id,
    { onDelete: "set null" },
  ),
  pricingLeadUserId: text("pricing_lead_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  notes: text("notes").notNull().default(""),
  // BL-FB-GEN-THEMES — 1-3 win themes the AI threads into every
  // section draft. Capped at 3 by app code; each theme is a short
  // title + a one-sentence statement.
  winThemes: jsonb("win_themes")
    .$type<{ title: string; statement: string }[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),
  // BL-AIP-5b — outline built from Section L (null until bootstrapped).
  bootstrap: jsonb("bootstrap").$type<ProposalBootstrapRecord>(),
  // BL-FB-SCAN-CONTINUOUS — marker for "content changed since the
  // last health scan". NULL = fresh; set to the timestamp of the
  // first dirtying edit so callers can decide whether a re-scan is
  // worth firing (debounce window).
  scanDirtySince: timestamp("scan_dirty_since"),
  // BL-AIP-4 — background-scan retry policy (drizzle/0081). Failures
  // back off exponentially; after SCAN_MAX_ATTEMPTS the dirty flag is
  // dropped so one broken proposal cannot block the queue.
  scanAttempts: integer("scan_attempts").notNull().default(0),
  scanNextAttemptAt: timestamp("scan_next_attempt_at"),
  createdByUserId: text("created_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  organizationIdIdx: index("proposal_organization_id_idx").on(t.organizationId),
}));

export type ProposalWinTheme = { title: string; statement: string };

/**
 * BL-FB-SCAN-CONTINUOUS — persisted health-scan result, one row per
 * proposal (UPSERT on each scan run).
 *
 * Mirrors the on-demand shape from `runProposalScanAction`:
 *   - overallScore: strong / needs_work / critical
 *   - summary: 2-3 sentence health summary
 *   - sectionIssues: array of { sectionId, sectionTitle, issue, severity }
 *   - topRecommendations: array of strings
 *   - stubbed: provider was in stub mode
 *
 * Indexed by both `proposal_id` (UNIQUE, drives the UPSERT) and
 * `organization_id` (tenant-scope query path).
 */
export type ProposalScanSectionIssue = {
  sectionId: string;
  sectionTitle: string;
  issue: string;
  severity: "high" | "medium" | "low";
};

// BL-FB-SCAN-THEMES — per-section win-theme coverage returned by the scan.
export type SectionThemeCoverage = {
  sectionId: string;
  sectionTitle: string;
  reinforced: string[];
  missing: string[];
};

// BL-FB-SCAN-CONTRADICTION — a cross-section factual inconsistency.
export type ProposalScanContradiction = {
  section1Id: string;
  section1Title: string;
  section2Id: string;
  section2Title: string;
  claim1: string;
  claim2: string;
  explanation: string;
  severity: "high" | "medium" | "low";
};

export const proposalScanResults = pgTable(
  "proposal_scan_result",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    proposalId: uuid("proposal_id")
      .notNull()
      .unique()
      .references(() => proposals.id, { onDelete: "cascade" }),
    overallScore: text("overall_score").notNull().default("needs_work"),
    summary: text("summary").notNull().default(""),
    sectionIssues: jsonb("section_issues")
      .$type<ProposalScanSectionIssue[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    topRecommendations: jsonb("top_recommendations")
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    sectionThemeCoverage: jsonb("section_theme_coverage")
      .$type<SectionThemeCoverage[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    // BL-FB-SCAN-CONTRADICTION — cross-section conflicting claims.
    contradictions: jsonb("contradictions")
      .$type<ProposalScanContradiction[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    stubbed: boolean("stubbed").notNull().default(false),
    generatedAt: timestamp("generated_at").notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("proposal_scan_result_org_idx").on(t.organizationId),
  }),
);

export type ProposalScanResult = typeof proposalScanResults.$inferSelect;
export type NewProposalScanResult = typeof proposalScanResults.$inferInsert;

// BL-11 — Brain self-improvement loop. One row per AI draft generated;
// `accepted_fraction` is computed when the user saves the section and
// measures how much of the AI text survived editing (0 = replaced, 1 = kept).
// A/B comparisons share an `ab_pair_id`; `selected` marks the chosen variant.
export const sectionDraftSignals = pgTable(
  "section_draft_signal",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    // FK to proposal_section per drizzle/0067 (BL-TENANT-DRIFT mirror).
    sectionId: uuid("section_id")
      .notNull()
      .references((): AnyPgColumn => proposalSections.id, { onDelete: "cascade" }),
    createdByUserId: text("created_by_user_id").notNull(),
    mode: text("mode").notNull().default("draft"),
    sectionKind: text("section_kind").notNull().default(""),
    draftText: text("draft_text").notNull(),
    draftWordCount: integer("draft_word_count").notNull().default(0),
    acceptedWordCount: integer("accepted_word_count"),
    acceptedFraction: real("accepted_fraction"),
    stubbed: boolean("stubbed").notNull().default(false),
    abPairId: uuid("ab_pair_id"),
    abVariant: text("ab_variant"),
    selected: boolean("selected"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => ({
    orgCreatedIdx: index("sds_org_created_idx").on(
      t.organizationId,
      t.createdAt,
    ),
    sectionIdx: index("sds_section_idx").on(t.sectionId),
  }),
);

export type SectionDraftSignal = typeof sectionDraftSignals.$inferSelect;
export type NewSectionDraftSignal = typeof sectionDraftSignals.$inferInsert;

// BL-AI-TELEMETRY — per-call AI ledger. One row per completeForTenant
// invocation (ok / error / quota_refused). `feature` + `variant` name the
// product surface; tokens, latency and model make cost and quality
// measurable per feature rather than per tenant only. Pruned by the daily
// prune cron (AI_CALL_LOG_RETENTION_DAYS, default 90).
export type AiCallStatus = "ok" | "error" | "quota_refused";

export const aiCallLogs = pgTable(
  "ai_call_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    feature: text("feature").notNull().default("unknown"),
    variant: text("variant").notNull().default(""),
    promptVersion: text("prompt_version").notNull().default(""),
    provider: text("provider").notNull().default(""),
    model: text("model").notNull().default(""),
    requestedModel: text("requested_model").notNull().default(""),
    status: text("status").$type<AiCallStatus>().notNull(),
    error: text("error"),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    // BL-AIX Phase 1g — the part of input_tokens read from / written to the
    // provider's prompt cache (input_tokens counts every prompt token).
    cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
    cacheWriteTokens: integer("cache_write_tokens").notNull().default(0),
    outputChars: integer("output_chars").notNull().default(0),
    maxTokens: integer("max_tokens"),
    latencyMs: integer("latency_ms").notNull().default(0),
    stubbed: boolean("stubbed").notNull().default(false),
    cacheSystem: boolean("cache_system").notNull().default(false),
    hasDocuments: boolean("has_documents").notNull().default(false),
    // BL-AI-TOOLS — structured-output outcome. `viaTool` = the provider
    // answered through the forced tool call; `parseOk` = payload passed
    // the caller's zod schema (null for free-text calls and stub answers).
    viaTool: boolean("via_tool").notNull().default(false),
    parseOk: boolean("parse_ok"),
    parseError: text("parse_error"),
    // BL-STAB-9 — why the provider stopped ("max_tokens" / "length" means
    // the answer was cut off at the output ceiling). Null before 0126.
    stopReason: text("stop_reason"),
    // BL-AIX Phase 1g-2 — served through a Message Batch (half price;
    // latency_ms is 0 because queue time is not provider latency).
    batched: boolean("batched").notNull().default(false),
    /** BL-AI-COST — the signed-in person of the request; null for scheduled work and for calls before drizzle/0187. */
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    orgCreatedIdx: index("acl_org_created_idx").on(
      t.organizationId,
      t.createdAt,
    ),
    featureCreatedIdx: index("acl_feature_created_idx").on(
      t.feature,
      t.createdAt,
    ),
    orgUserCreatedIdx: index("acl_org_user_created_idx").on(t.organizationId, t.userId, t.createdAt),
  }),
);

/**
 * BL-AI-COST part 3 — the warnings sent to a company's admins when its
 * monthly AI use reaches 80% or 100% of a limit (tokens or requests).
 * One row per company, month (YYYY-MM, UTC), measure and threshold: the
 * row is claimed before sending, so a warning goes once a month.
 */
export const aiUsageAlerts = pgTable(
  "ai_usage_alert",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    period: varchar("period", { length: 7 }).notNull(),
    /** "tokens" or "requests". */
    metric: varchar("metric", { length: 16 }).notNull(),
    /** 80 or 100. */
    threshold: integer("threshold").notNull(),
    used: bigint("used", { mode: "number" }).notNull().default(0),
    cap: bigint("cap", { mode: "number" }).notNull().default(0),
    recipients: integer("recipients").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    onceIdx: uniqueIndex("ai_usage_alert_once_uidx").on(t.organizationId, t.period, t.metric, t.threshold),
  }),
);

export type AiCallLog = typeof aiCallLogs.$inferSelect;
export type NewAiCallLog = typeof aiCallLogs.$inferInsert;

// BL-AIX Phase 1g-2 — one tenant's requests sent to the provider as a
// single Message Batch (half price, results within 24 hours). `requests`
// keeps what the collector needs to log each outcome like a live call;
// `context` is the feature's own (the scout run it came from).
export type AiBatchStatus = "submitted" | "processing" | "processed" | "failed";
export type AiBatchRequestMeta = {
  customId: string;
  requestedModel: string;
  maxTokens: number | null;
  cacheSystem: boolean;
  hasDocuments: boolean;
};

export const aiBatches = pgTable(
  "ai_batch",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    feature: text("feature").notNull(),
    promptVersion: text("prompt_version").notNull().default(""),
    provider: text("provider").notNull().default("anthropic"),
    externalId: text("external_id").notNull(),
    status: text("status").$type<AiBatchStatus>().notNull().default("submitted"),
    requests: jsonb("requests").$type<AiBatchRequestMeta[]>().notNull().default(sql`'[]'::jsonb`),
    context: jsonb("context").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    succeeded: integer("succeeded").notNull().default(0),
    failed: integer("failed").notNull().default(0),
    error: text("error"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => ({
    orgSubmittedIdx: index("ai_batch_org_submitted_idx").on(t.organizationId, t.submittedAt),
    statusCheckedIdx: index("ai_batch_status_checked_idx").on(t.status, t.checkedAt),
  }),
);

export type AiBatch = typeof aiBatches.$inferSelect;

// BL-FB-CHAT-PERSIST — one row per turn of the AI-assist chat on a
// proposal section. The server reads the last N turns as model context
// and appends the new pair after a successful reply. `user_id` is the
// author of a user turn (and the requester for the assistant turn);
// null once the user is deleted.
/** BL-FB-CHAT-MULTI — "note" is a teammate's message on the thread that calls no model. */
export type SectionChatRole = "user" | "assistant" | "note";

export const sectionChatMessages = pgTable(
  "section_chat_message",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => proposalSections.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    role: text("role").$type<SectionChatRole>().notNull(),
    content: text("content").notNull(),
    stubbed: boolean("stubbed").notNull().default(false),
    // BL-FB-CHAT-MULTI Slice 2 — the message this one answers
    // (drizzle/0102); null for a top-level message, cleared when the
    // parent is deleted.
    replyToMessageId: uuid("reply_to_message_id").references(
      (): AnyPgColumn => sectionChatMessages.id,
      { onDelete: "set null" },
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    sectionCreatedIdx: index("scm_section_created_idx").on(
      t.sectionId,
      t.createdAt,
    ),
    orgCreatedIdx: index("scm_org_created_idx").on(
      t.organizationId,
      t.createdAt,
    ),
  }),
);

export type SectionChatMessage = typeof sectionChatMessages.$inferSelect;
export type NewSectionChatMessage = typeof sectionChatMessages.$inferInsert;

/**
 * BL-FB-CHAT-MULTI Slice 2 — when a member last looked at a section's
 * thread (drizzle/0102): one row per (section, user), upserted when the
 * chat opens; messages newer than it, by anyone else, are "new since you
 * looked". Every row carries organization_id.
 */
export const sectionChatReads = pgTable(
  "section_chat_read",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => proposalSections.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lastReadAt: timestamp("last_read_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    sectionUserIdx: uniqueIndex("scr_section_user_idx").on(t.sectionId, t.userId),
    orgUserIdx: index("scr_org_user_idx").on(t.organizationId, t.userId),
  }),
);

export type SectionChatRead = typeof sectionChatReads.$inferSelect;

/**
 * BL-FB-CHAT-MULTI Slice 3 — who has a section open (drizzle/0112): the
 * last check-in of each member's open section. "Here" = seen in the last
 * 75 seconds; stale rows are swept on the next check-in.
 */
export const sectionPresence = pgTable(
  "section_presence",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => proposalSections.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lastSeenAt: timestamp("last_seen_at").notNull().defaultNow(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.organizationId, t.sectionId, t.userId] }),
  }),
);

/**
 * BL-FB-CHAT-UPLOAD — a document dropped into a section's chat
 * (drizzle/0092). Holds the extracted text, scoped to the section's
 * conversation: it reaches the model as reference and never the Brain
 * until the author saves it to Knowledge (`savedArtifactId`). Clearing
 * the chat removes the rows. Every row carries organization_id.
 */
export const sectionChatAttachments = pgTable(
  "section_chat_attachment",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => proposalSections.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    fileName: text("file_name").notNull().default(""),
    contentType: text("content_type").notNull().default(""),
    fileSize: integer("file_size").notNull().default(0),
    text: text("text").notNull().default(""),
    chars: integer("chars").notNull().default(0),
    savedArtifactId: uuid("saved_artifact_id").references((): AnyPgColumn => knowledgeArtifacts.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgSectionIdx: index("sca_org_section_idx").on(t.organizationId, t.sectionId),
  }),
);

export type SectionChatAttachment = typeof sectionChatAttachments.$inferSelect;

// BL-FB-X-PWIN-MODEL — frozen PWin estimates. `trigger` is "apply"
// (a user applied the model value to the opportunity record),
// "outcome" (a proposal was decided; `outcome` is set) or, since
// BL-AIP-7b, "nightly" (the cron froze the estimate of a live
// opportunity because it changed, or as a weekly baseline). The outcome
// rows are what the Brier score is computed from; the nightly rows are
// what "PWin movers" are computed from.
export type PwinSnapshotTriggerKind = "apply" | "outcome" | "nightly";

export const pwinSnapshots = pgTable(
  "pwin_snapshot",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    proposalId: uuid("proposal_id").references(() => proposals.id, {
      onDelete: "set null",
    }),
    probability: real("probability").notNull(),
    pwin: integer("pwin").notNull(),
    manualPwin: integer("manual_pwin"),
    confidence: text("confidence").notNull().default("low"),
    factors: jsonb("factors")
      .$type<{ key: string; label: string; logOdds: number; detail: string }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    prior: jsonb("prior").$type<Record<string, unknown>>().notNull().default({}),
    calibration: jsonb("calibration")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    modelVersion: text("model_version").notNull(),
    trigger: text("trigger").$type<PwinSnapshotTriggerKind>().notNull(),
    outcome: text("outcome"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    oppCreatedIdx: index("pwin_snapshot_opp_created_idx").on(
      t.opportunityId,
      t.createdAt,
    ),
    orgCreatedIdx: index("pwin_snapshot_org_created_idx").on(
      t.organizationId,
      t.createdAt,
    ),
  }),
);

export type PwinSnapshot = typeof pwinSnapshots.$inferSelect;
export type NewPwinSnapshot = typeof pwinSnapshots.$inferInsert;

// BL-TENANT-AUDIT part 2d-4 (drizzle/0211): `organization_id`, backfilled; a
// trigger fills it from the proposal when an insert omits it and refuses
// another company's.
export const proposalSections = pgTable("proposal_section", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  proposalId: uuid("proposal_id")
    .notNull()
    .references(() => proposals.id, { onDelete: "cascade" }),
  kind: proposalSectionKindEnum("kind").notNull(),
  title: text("title").notNull(),
  ordering: integer("ordering").notNull().default(0),
  content: text("content").notNull().default(""),
  bodyDoc: jsonb("body_doc")
    .$type<TipTapDoc>()
    .notNull()
    .default({ type: "doc", content: [] }),
  status: proposalSectionStatusEnum("status").notNull().default("not_started"),
  wordCount: integer("word_count").notNull().default(0),
  pageLimit: integer("page_limit"),
  // BL-AIP-5b — what Section L says this section must contain; the
  // drafter reads it as the section's brief (migration 0086).
  instructions: text("instructions").notNull().default(""),
  // BL-FB-GEN-VOC — whether AI drafts and chat for this section echo the
  // customer's own phrases (drizzle/0091). On by default.
  echoCustomerVoice: boolean("echo_customer_voice").notNull().default(true),
  // BL-FB-CHAT-MULTI Slice 2 — whether the chat model reads the team's
  // notes on this section as context (drizzle/0102). Off by default:
  // notes are for people unless the team says otherwise.
  chatNotesToModel: boolean("chat_notes_to_model").notNull().default(false),
  authorUserId: text("author_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  /** BL-NAV-LIFECYCLE 4b-2 (P-4) — the day the part is due, set on the opportunity's Plan tab; YYYY-MM-DD, no hours (drizzle/0163). */
  dueDate: date("due_date", { mode: "string" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  proposalIdIdx: index("proposal_section_proposal_id_idx").on(t.proposalId),
  orgProposalIdx: index("proposal_section_org_proposal_idx").on(t.organizationId, t.proposalId),
  dueDateIdx: index("proposal_section_due_date_idx").on(t.dueDate),
}));

/**
 * BL-9 Slice 5b — version snapshots of proposal sections.
 *
 * Each snapshot captures the projected ProseMirror JSON (body_doc) at
 * a point in time. `kind` is `'manual'` for user-triggered snapshots
 * (toolbar button) or `'auto'` for stage-transition checkpoints. The
 * author's name is denormalized into `created_by_name_snapshot` so a
 * later display can show the author even after the user is removed.
 *
 * `organization_id` is denormalized from the proposal so the static
 * isolation checker auto-registers this table and per-tenant queries
 * stay one-hop.
 */
export const proposalSectionSnapshots = pgTable(
  "proposal_section_snapshot",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    proposalSectionId: uuid("proposal_section_id")
      .notNull()
      .references(() => proposalSections.id, { onDelete: "cascade" }),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("manual"),
    label: text("label").notNull().default(""),
    bodyDoc: jsonb("body_doc")
      .$type<TipTapDoc>()
      .notNull()
      .default({ type: "doc", content: [] }),
    wordCount: integer("word_count").notNull().default(0),
    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdByNameSnapshot: text("created_by_name_snapshot").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    sectionIdIdx: index("proposal_section_snapshot_section_id_idx").on(
      t.proposalSectionId,
      t.createdAt,
    ),
    orgIdIdx: index("proposal_section_snapshot_org_id_idx").on(
      t.organizationId,
      t.createdAt,
    ),
  }),
);

/**
 * BL-AIX Phase 0d — requirement text a team removed from a proposal's
 * compliance matrix (drizzle/0114). "Seed from solicitation" skips it,
 * so a row deleted as a false positive doesn't come back on the next
 * seed. One row per (proposal, normalized text).
 */
export const complianceSeedDismissals = pgTable(
  "compliance_seed_dismissal",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    requirementKey: text("requirement_key").notNull(),
    requirementText: text("requirement_text").notNull().default(""),
    dismissedByUserId: text("dismissed_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.proposalId, t.requirementKey] }),
    orgIdx: index("compliance_seed_dismissal_org_idx").on(t.organizationId, t.proposalId),
  }),
);

/**
 * BL-9 Slice 7 — one row per accept / reject of a tracked change,
 * written by `recordChangeDecisionsAction` (drizzle/0078). The section
 * drafter reads the org's recent rows to learn what owners keep and
 * strike (src/lib/edit-feedback.ts); the AI Draft Insights panel reads
 * the per-proposal acceptance rates.
 */
export const sectionChangeDecisions = pgTable(
  "section_change_decision",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => proposalSections.id, { onDelete: "cascade" }),
    sectionKind: text("section_kind").notNull().default(""),
    /** The client-side change id carried on the TipTap mark. */
    changeId: text("change_id").notNull(),
    /** "insert" | "delete" — which mark the change carried. */
    changeType: text("change_type").notNull(),
    /** "accept" | "reject". */
    decision: text("decision").notNull(),
    /** True when resolved by accept-all / reject-all. */
    bulk: boolean("bulk").notNull().default(false),
    authorUserId: text("author_user_id").notNull().default(""),
    authorNameSnapshot: text("author_name_snapshot").notNull().default(""),
    decidedByUserId: text("decided_by_user_id").notNull(),
    /** The affected text, capped at write time. */
    changeText: text("text").notNull().default(""),
    wordCount: integer("word_count").notNull().default(0),
    /**
     * BL-NAV-LIFECYCLE 5d — the colour-team round the suggestion came from, when its
     * author was a reviewer on one (drizzle/0175). Null for a teammate's own edit.
     */
    reviewId: uuid("review_id").references((): AnyPgColumn => proposalReviews.id, { onDelete: "set null" }),
    reviewColor: text("review_color"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    reviewIdx: index("scd_review_idx").on(t.reviewId).where(sql`${t.reviewId} IS NOT NULL`),
    orgCreatedIdx: index("scd_org_created_idx").on(t.organizationId, t.createdAt),
    orgKindDecisionIdx: index("scd_org_kind_decision_idx").on(
      t.organizationId,
      t.sectionKind,
      t.decision,
      t.createdAt,
    ),
    proposalIdx: index("scd_proposal_idx").on(t.proposalId),
    sectionIdx: index("scd_section_idx").on(t.sectionId),
  }),
);

export type SectionChangeDecision = typeof sectionChangeDecisions.$inferSelect;
export type NewSectionChangeDecision = typeof sectionChangeDecisions.$inferInsert;

/**
 * BL-NAV-LIFECYCLE 5d — how much of a section's AI draft was still in its
 * text when a review round started (drizzle/0175). One row per (round,
 * section), written once by `measureRetentionAtReview`
 * (src/lib/draft-retention.ts); the Draft insights panel reads them.
 */
export const sectionDraftRetentions = pgTable(
  "section_draft_retention",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => proposalSections.id, { onDelete: "cascade" }),
    reviewId: uuid("review_id")
      .notNull()
      .references((): AnyPgColumn => proposalReviews.id, { onDelete: "cascade" }),
    reviewColor: text("review_color").notNull(),
    sectionKind: text("section_kind").notNull().default(""),
    draftWordCount: integer("draft_word_count").notNull().default(0),
    keptWordCount: integer("kept_word_count").notNull().default(0),
    keptFraction: real("kept_fraction").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    reviewSectionIdx: uniqueIndex("section_draft_retention_review_section_idx").on(t.reviewId, t.sectionId),
    orgProposalIdx: index("section_draft_retention_org_proposal_idx").on(t.organizationId, t.proposalId),
  }),
);

/**
 * BL-NAV-LIFECYCLE 5d-2 — a tenant's style note for one section kind
 * (drizzle/0176): what its writers and reviewers cut, add and prefer,
 * rebuilt weekly from the tenant's own edits by `runStyleNoteCron`
 * (src/lib/style-note.ts). `body` is a `StyleNoteBody`
 * (src/lib/style-note-logic.ts). Never read across tenants.
 */
export const sectionStyleNotes = pgTable(
  "section_style_note",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    sectionKind: text("section_kind").notNull(),
    body: jsonb("body").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    sampleSize: integer("sample_size").notNull().default(0),
    builtAt: timestamp("built_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    pk: primaryKey({ name: "section_style_note_pk", columns: [t.organizationId, t.sectionKind] }),
  }),
);

export type TipTapDoc = {
  type: "doc";
  content: TipTapNode[];
};
export type TipTapNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
  text?: string;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
};

export type Proposal = typeof proposals.$inferSelect;
export type NewProposal = typeof proposals.$inferInsert;
export type ProposalStage = (typeof proposalStageEnum.enumValues)[number];
export type ProposalSection = typeof proposalSections.$inferSelect;
export type NewProposalSection = typeof proposalSections.$inferInsert;
export type ProposalSectionKind =
  (typeof proposalSectionKindEnum.enumValues)[number];
export type ProposalSectionStatus =
  (typeof proposalSectionStatusEnum.enumValues)[number];
export type ProposalSectionSnapshot =
  typeof proposalSectionSnapshots.$inferSelect;
export type NewProposalSectionSnapshot =
  typeof proposalSectionSnapshots.$inferInsert;
/** `ai_draft` (BL-NAV-LIFECYCLE 5d) is the text FORGE AI wrote, kept so the final text can be compared with it. */
export type ProposalSectionSnapshotKind = "manual" | "auto" | "ai_draft";

export const companyRelationshipEnum = pgEnum("company_relationship", [
  "customer",
  "prime",
  "subcontractor",
  "competitor",
  "teaming_partner",
  "watchlist",
]);

export const companies = pgTable("company", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  uei: text("uei").notNull().default(""),
  cageCode: text("cage_code").notNull().default(""),
  dunsNumber: text("duns_number").notNull().default(""),
  website: text("website").notNull().default(""),
  email: text("email").notNull().default(""),
  phone: text("phone").notNull().default(""),
  contactName: text("contact_name").notNull().default(""),
  contactTitle: text("contact_title").notNull().default(""),
  addressLine1: text("address_line1").notNull().default(""),
  addressLine2: text("address_line2").notNull().default(""),
  city: text("city").notNull().default(""),
  state: text("state").notNull().default(""),
  zip: text("zip").notNull().default(""),
  country: text("country").notNull().default("USA"),
  primaryNaics: text("primary_naics").notNull().default(""),
  naicsList: text("naics_list")
    .array()
    .notNull()
    .default(sql`ARRAY[]::text[]`),
  sbaCertifications: text("sba_certifications")
    .array()
    .notNull()
    .default(sql`ARRAY[]::text[]`),
  registrationStatus: text("registration_status").notNull().default(""),
  registrationExpirationDate: timestamp("registration_expiration_date"),
  relationship: companyRelationshipEnum("relationship")
    .notNull()
    .default("watchlist"),
  notes: text("notes").notNull().default(""),
  syncSource: text("sync_source").notNull().default("manual"),
  lastSyncedAt: timestamp("last_synced_at"),
  createdByUserId: text("created_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  organizationIdIdx: index("company_organization_id_idx").on(t.organizationId),
}));

export type Company = typeof companies.$inferSelect;
export type NewCompany = typeof companies.$inferInsert;
export type CompanyRelationship =
  (typeof companyRelationshipEnum.enumValues)[number];

/**
 * BL-FB-X-CRM — a person we know at a customer agency: role, how to
 * reach them, when we last spoke and when we should next. `agencyKey`
 * is the normalised agency name (`agencyKey()` in crm-logic.ts) that
 * matches an opportunity's agency to the people we know there. Role
 * and touch kind are text with the vocabulary in crm-logic.ts.
 */
export const customerContacts = pgTable(
  "customer_contact",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    agency: text("agency").notNull().default(""),
    agencyKey: text("agency_key").notNull().default(""),
    office: text("office").notNull().default(""),
    name: text("name").notNull(),
    title: text("title").notNull().default(""),
    role: text("role").notNull().default("other"),
    email: text("email").notNull().default(""),
    phone: text("phone").notNull().default(""),
    notes: text("notes").notNull().default(""),
    /** Our side's relationship owner. */
    ownerUserId: text("owner_user_id").references(() => users.id, { onDelete: "set null" }),
    lastTouchAt: timestamp("last_touch_at"),
    nextTouchAt: timestamp("next_touch_at"),
    touchCount: integer("touch_count").notNull().default(0),
    /** BL-FB-X-CRM Slice 2 — the next-touch date the owner was last reminded about; a new date re-arms. */
    touchReminderFor: timestamp("touch_reminder_for"),
    createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    orgAgencyIdx: index("customer_contact_org_agency_idx").on(t.organizationId, t.agencyKey),
  }),
);

/** BL-FB-X-CRM — one interaction with a contact; the dates on the contact roll up from these. */
export const customerTouches = pgTable(
  "customer_touch",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => customerContacts.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("note"),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
    summary: text("summary").notNull().default(""),
    opportunityId: uuid("opportunity_id").references(() => opportunities.id, { onDelete: "set null" }),
    /** A follow-up agreed in this touch; copied onto the contact. */
    nextTouchAt: timestamp("next_touch_at"),
    loggedByUserId: text("logged_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    orgContactIdx: index("customer_touch_org_contact_idx").on(t.organizationId, t.contactId, t.occurredAt),
  }),
);

export type CustomerContact = typeof customerContacts.$inferSelect;
export type CustomerTouch = typeof customerTouches.$inferSelect;

/** BL-FB-X-CRM Slice 3 — what the contacts pages show for an agency's procurement history (crm-history.ts builds it). */
export type AgencyHistoryPayload = {
  agency: string;
  awards: {
    awardId: string;
    recipientName: string;
    amount: number;
    awardingSubAgency: string;
    awardType: string;
    startDate: string | null;
    endDate: string | null;
    description: string;
    naicsCode: string;
    setAsideCode: string;
    uiUrl: string;
  }[];
  summary: {
    awards: number;
    totalObligated: number;
    topRecipients: { name: string; amount: number; awards: number }[];
    naicsMix: { code: string; amount: number }[];
    endingWithinYear: number;
    latestEndDate: string | null;
    subAgencies: string[];
  };
  totalRecords: number;
  naicsFiltered: boolean;
  matchedAs: "subagency" | "agency";
};

/**
 * BL-FB-X-CRM Slice 3 — what USAspending last said about an agency, per
 * tenant (drizzle/0103): kept a day so the panel opens instantly and the
 * public API is asked at most once per agency per day. Every row carries
 * organization_id.
 */
export const agencyHistoryCache = pgTable(
  "agency_history_cache",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    agencyKey: text("agency_key").notNull(),
    agency: text("agency").notNull(),
    payload: jsonb("payload").$type<AgencyHistoryPayload>().notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgAgencyIdx: uniqueIndex("agency_history_cache_org_agency_idx").on(t.organizationId, t.agencyKey),
  }),
);

export type AgencyHistoryCacheRow = typeof agencyHistoryCache.$inferSelect;

/** BL-FB-GEN-VOICE — what `analyzeVoice()` (voice-logic.ts) measures in an author's writing. */
export type VoiceMetrics = {
  words: number;
  sentences: number;
  paragraphs: number;
  avgSentenceLength: number;
  sentenceLengthSpread: number;
  avgParagraphSentences: number;
  longWordRate: number;
  passiveRate: number;
  wePerThousand: number;
  youPerThousand: number;
  iPerThousand: number;
  contractionsPerThousand: number;
  numbersPerThousand: number;
  listRate: number;
  openers: string[];
  phrases: string[];
  vocabulary: string[];
};

/**
 * BL-FB-GEN-VOICE — one author's writing voice in one organization:
 * the measured profile, the traits it reads as, the prompt guidance the
 * drafter and chat receive for sections this author owns, and the
 * author's own notes. Rebuilt from their sections and pasted samples.
 */
export const authorVoiceProfiles = pgTable(
  "author_voice_profile",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    enabled: boolean("enabled").notNull().default(true),
    metrics: jsonb("metrics").$type<VoiceMetrics>(),
    traits: jsonb("traits").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    guidance: text("guidance").notNull().default(""),
    customGuidance: text("custom_guidance").notNull().default(""),
    sampleCount: integer("sample_count").notNull().default(0),
    sampleWords: integer("sample_words").notNull().default(0),
    builtAt: timestamp("built_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    orgUserIdx: uniqueIndex("author_voice_profile_org_user_idx").on(t.organizationId, t.userId),
  }),
);

/** BL-FB-GEN-VOICE — a text the author pasted as a sample of their writing. */
export const authorVoiceSamples = pgTable(
  "author_voice_sample",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    source: text("source").notNull().default("pasted"),
    title: text("title").notNull().default(""),
    text: text("text").notNull(),
    words: integer("words").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    orgUserIdx: index("author_voice_sample_org_user_idx").on(t.organizationId, t.userId),
  }),
);

export type AuthorVoiceProfile = typeof authorVoiceProfiles.$inferSelect;

export const reviewColorEnum = pgEnum("review_color", [
  "pink",
  "red",
  "gold",
  "white_gloves",
  // BL-FB-X-COLOR-TEAM — pricing / cost-volume review (migration 0094).
  "green",
]);

export const reviewStatusEnum = pgEnum("review_status", [
  "scheduled",
  "in_progress",
  "complete",
  "cancelled",
]);

export const reviewVerdictEnum = pgEnum("review_verdict", [
  "pass",
  "conditional",
  "fail",
]);

// BL-TENANT-AUDIT part 2d-2 (drizzle/0209): `organization_id` on the five
// review tables, backfilled; a trigger fills it from the proposal (or, for the
// four children, the review) when an insert omits it and refuses another
// company's.
export const proposalReviews = pgTable("proposal_review", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  proposalId: uuid("proposal_id")
    .notNull()
    .references(() => proposals.id, { onDelete: "cascade" }),
  color: reviewColorEnum("color").notNull(),
  status: reviewStatusEnum("status").notNull().default("scheduled"),
  verdict: reviewVerdictEnum("verdict"),
  summary: text("summary").notNull().default(""),
  dueDate: timestamp("due_date"),
  startedByUserId: text("started_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  startedAt: timestamp("started_at"),
  closedAt: timestamp("closed_at"),
  /** BL-FB-X-COLOR-TEAM — the lead's charge to the reviewers for this round. */
  instructions: text("instructions").notNull().default(""),
  /**
   * BL-FB-X-COLOR-TEAM — the checklist this round was started with: a
   * copy of the colour's template (edited or not), so a later template
   * change never rewrites a closed round.
   */
  checklist: jsonb("checklist").$type<ReviewChecklistItem[]>().notNull().default(sql`'[]'::jsonb`),
  /** BL-FB-X-COLOR-TEAM Slice 2 — the closed round whose open comments were carried into this one. */
  carriedFromReviewId: uuid("carried_from_review_id").references((): AnyPgColumn => proposalReviews.id, { onDelete: "set null" }),
  /** BL-FB-X-COLOR-TEAM Slice 2 — AI summary of the consolidated report, as last generated. */
  aiSummary: jsonb("ai_summary").$type<ReviewAiSummary>(),
  aiSummaryAt: timestamp("ai_summary_at"),
  /** BL-FB-X-COLOR-TEAM Slice 2 — the once-only due-date reminder to unsubmitted reviewers. */
  dueReminderSentAt: timestamp("due_reminder_sent_at"),
  /** BL-FB-X-COLOR-TEAM Slice 4 — this round's own reminder cadence (drizzle/0111); null = the tenant's. */
  reminderDaysBefore: integer("reminder_days_before"),
  reminderRepeatDays: integer("reminder_repeat_days"),
  /** BL-NAV-LIFECYCLE 5c — the meeting link the lead pastes and its start time (drizzle/0170). FORGE creates no meeting. */
  meetingUrl: text("meeting_url"),
  meetingAt: timestamp("meeting_at"),
  /** When "Send invites" last went out, and when the day-before reminder did. */
  meetingInvitesSentAt: timestamp("meeting_invites_sent_at"),
  meetingReminderSentAt: timestamp("meeting_reminder_sent_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  orgProposalIdx: index("proposal_review_org_proposal_idx").on(t.organizationId, t.proposalId),
}));

/** One line of a review round's checklist (`proposal_review.checklist`). */
export type ReviewChecklistItem = { key: string; label: string; hint?: string };

/** BL-FB-X-COLOR-TEAM Slice 2 — what the round's reviewers said, in brief (`proposal_review.ai_summary`). */
export type ReviewAiSummary = {
  headline: string;
  themes: { title: string; detail: string; sections: string[] }[];
  mustFix: string[];
  strengths: string[];
  nextSteps: string[];
  /** True when the heuristic summary stood in for the model. */
  fallback: boolean;
  model: string;
};

export const proposalReviewAssignments = pgTable(
  "proposal_review_assignment",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    reviewId: uuid("review_id")
      .notNull()
      .references(() => proposalReviews.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sectionId: uuid("section_id").references(() => proposalSections.id, {
      onDelete: "set null",
    }),
    verdict: reviewVerdictEnum("verdict"),
    summary: text("summary").notNull().default(""),
    submittedAt: timestamp("submitted_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.reviewId, t.userId] }),
    orgReviewIdx: index("proposal_review_assignment_org_review_idx").on(t.organizationId, t.reviewId),
  }),
);

export const proposalReviewComments = pgTable("proposal_review_comment", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  reviewId: uuid("review_id")
    .notNull()
    .references(() => proposalReviews.id, { onDelete: "cascade" }),
  sectionId: uuid("section_id").references(() => proposalSections.id, {
    onDelete: "set null",
  }),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  body: text("body").notNull(),
  resolved: boolean("resolved").notNull().default(false),
  /** BL-FB-X-COLOR-TEAM Slice 2 — the earlier round's comment this one carries forward. */
  carriedFromCommentId: uuid("carried_from_comment_id").references((): AnyPgColumn => proposalReviewComments.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => ({
  orgReviewIdx: index("proposal_review_comment_org_review_idx").on(t.organizationId, t.reviewId),
}));

/**
 * BL-FB-X-COLOR-TEAM — a reviewer scoped to several sections of one
 * round. No rows = the reviewer reads the whole proposal. The first
 * section is mirrored onto `proposal_review_assignment.section_id` for
 * readers that predate this table.
 */
export const proposalReviewSectionAssignments = pgTable(
  "proposal_review_section_assignment",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    reviewId: uuid("review_id")
      .notNull()
      .references(() => proposalReviews.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => proposalSections.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.reviewId, t.userId, t.sectionId] }),
    sectionIdx: index("proposal_review_section_assignment_section_idx").on(t.reviewId, t.sectionId),
    orgReviewIdx: index("proposal_review_section_assignment_org_review_idx").on(t.organizationId, t.reviewId),
  }),
);

/** BL-FB-X-COLOR-TEAM — one reviewer's tick (and note) on one checklist line of a round. */
export const proposalReviewChecklistItems = pgTable(
  "proposal_review_checklist_item",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    reviewId: uuid("review_id")
      .notNull()
      .references(() => proposalReviews.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    itemKey: text("item_key").notNull(),
    checked: boolean("checked").notNull().default(false),
    note: text("note").notNull().default(""),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    uniqueIdx: uniqueIndex("proposal_review_checklist_item_unique_idx").on(t.reviewId, t.userId, t.itemKey),
    orgReviewIdx: index("proposal_review_checklist_item_org_review_idx").on(t.organizationId, t.reviewId),
  }),
);

export type ProposalReview = typeof proposalReviews.$inferSelect;
export type NewProposalReview = typeof proposalReviews.$inferInsert;
export type ProposalReviewSectionAssignment = typeof proposalReviewSectionAssignments.$inferSelect;
export type ProposalReviewChecklistItemRow = typeof proposalReviewChecklistItems.$inferSelect;
export type ReviewColor = (typeof reviewColorEnum.enumValues)[number];
export type ReviewStatus = (typeof reviewStatusEnum.enumValues)[number];
export type ReviewVerdict = (typeof reviewVerdictEnum.enumValues)[number];
export type ProposalReviewAssignment =
  typeof proposalReviewAssignments.$inferSelect;
export type NewProposalReviewAssignment =
  typeof proposalReviewAssignments.$inferInsert;
export type ProposalReviewComment = typeof proposalReviewComments.$inferSelect;
export type NewProposalReviewComment =
  typeof proposalReviewComments.$inferInsert;

export const complianceCategoryEnum = pgEnum("compliance_category", [
  "section_l",
  "section_m",
  "section_c",
  "far_clause",
  "other",
]);

export const complianceStatusEnum = pgEnum("compliance_status", [
  "not_addressed",
  "partial",
  "complete",
  "not_applicable",
]);

export const complianceOwnerStatusEnum = pgEnum("compliance_owner_status", [
  "unassigned",
  "assigned",
  "in_progress",
  "complete",
  "blocked",
]);

/**
 * Phase 14c — compliance pre-flight AI assessment.
 *
 * Stored alongside the human-set `status` so the AI never overwrites
 * a reviewer's call. The UI surfaces this as a "Pre-flight says…"
 * chip with a one-click "Accept" action.
 */
export type ComplianceAIAssessment = {
  suggestedStatus: ComplianceStatus;
  confidence: "high" | "medium" | "low";
  gap: string;
  suggestion: string;
  model: string;
};

// BL-TENANT-AUDIT part 2d-3 (drizzle/0210): `organization_id`, backfilled; a
// trigger fills it from the proposal when an insert omits it and refuses
// another company's.
export const complianceItems = pgTable("compliance_item", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  proposalId: uuid("proposal_id")
    .notNull()
    .references(() => proposals.id, { onDelete: "cascade" }),
  category: complianceCategoryEnum("category").notNull().default("section_l"),
  number: text("number").notNull().default(""),
  requirementText: text("requirement_text").notNull(),
  volume: text("volume").notNull().default(""),
  rfpPageReference: text("rfp_page_reference").notNull().default(""),
  proposalSectionId: uuid("proposal_section_id").references(
    () => proposalSections.id,
    { onDelete: "set null" },
  ),
  proposalPageReference: text("proposal_page_reference").notNull().default(""),
  status: complianceStatusEnum("status").notNull().default("not_addressed"),
  notes: text("notes").notNull().default(""),
  ordering: integer("ordering").notNull().default(0),
  ownerUserId: text("owner_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  ownerStatus: complianceOwnerStatusEnum("owner_status")
    .notNull()
    .default("unassigned"),
  createdByUserId: text("created_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  // Phase 14c — last AI pre-flight result for this item.
  aiAssessment: jsonb("ai_assessment").$type<ComplianceAIAssessment | null>(),
  aiAssessedAt: timestamp("ai_assessed_at"),
  // BL-FB-SOL-QA — the contracting officer's answer that refines this
  // requirement, when one matched at ingest (drizzle/0093).
  amendedByQaId: uuid("amended_by_qa_id").references((): AnyPgColumn => solicitationQa.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  proposalIdIdx: index("compliance_item_proposal_id_idx").on(t.proposalId),
  orgProposalIdx: index("compliance_item_org_proposal_idx").on(t.organizationId, t.proposalId),
}));

export type ComplianceItem = typeof complianceItems.$inferSelect;
export type NewComplianceItem = typeof complianceItems.$inferInsert;
export type ComplianceCategory =
  (typeof complianceCategoryEnum.enumValues)[number];
export type ComplianceStatus =
  (typeof complianceStatusEnum.enumValues)[number];
export type ComplianceOwnerStatus =
  (typeof complianceOwnerStatusEnum.enumValues)[number];

/**
 * BL-FB-CM-EVIDENCE — evidence linked to a compliance item.
 *
 * Each row is one piece of evidence supporting one requirement.
 * Label + snippet are cached at attach time so the matrix exports
 * cleanly even if the referenced entry is later edited or removed.
 */
export const complianceEvidenceKindEnum = pgEnum("compliance_evidence_kind", [
  "past_performance",
  "knowledge_entry",
  "section_paragraph",
]);

export const complianceItemEvidence = pgTable(
  "compliance_item_evidence",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    complianceItemId: uuid("compliance_item_id")
      .notNull()
      .references(() => complianceItems.id, { onDelete: "cascade" }),
    kind: complianceEvidenceKindEnum("kind").notNull(),
    refId: text("ref_id").notNull().default(""),
    label: text("label").notNull().default(""),
    snippet: text("snippet").notNull().default(""),
    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    itemIdx: index("compliance_item_evidence_item_idx").on(t.complianceItemId),
    orgIdx: index("compliance_item_evidence_org_idx").on(t.organizationId),
  }),
);

export type ComplianceItemEvidence =
  typeof complianceItemEvidence.$inferSelect;
export type NewComplianceItemEvidence =
  typeof complianceItemEvidence.$inferInsert;
export type ComplianceEvidenceKind =
  (typeof complianceEvidenceKindEnum.enumValues)[number];

export const notificationKindEnum = pgEnum("notification_kind", [
  "review_assigned",
  "review_section_assigned",
  "review_comment_mentioned",
  "review_completed",
  "opportunity_review_completed",
  "solicitation_role_assigned",
  // BL-SCOUT-AMEND — SAM.gov posted an amendment or a document (drizzle/0145).
  "solicitation_amended",
  // BL-NAV-LIFECYCLE 3c-2 — a partner submitted its capability answers (drizzle/0157).
  "partner_answered",
  // BL-NAV-LIFECYCLE 4a — named to a role on an opportunity's plan (drizzle/0159).
  "plan_role_assigned",
  // BL-NAV-LIFECYCLE 4b-1 — a milestone you own is due in 7, 3 or 1 days (drizzle/0161).
  "milestone_due_soon",
  // BL-NAV-LIFECYCLE 4b-2 — a section you own is past its due date with no draft (drizzle/0163).
  "proposal_section_overdue",
  // BL-AI-COST part 3 — the company's AI use reached 80% or 100% of a monthly limit (drizzle/0188).
  "ai_usage_threshold",
  // BL-STAB-15 — AI work you started finished or failed (drizzle/0189).
  "ai_job_finished",
  // BL-ACCESS-REQUEST phase 2b — a person asked to join the environment (drizzle/0199).
  "access_request",
  // BL-FILE-ACCESS part 1 — a writer asks a team lead to share a file with partners (drizzle/0212).
  "file_share_request",
  // BL-SCOUT-PORTAL-LOGIN part 3b — a portal asks for a one-time sign-in code (drizzle/0221).
  "portal_code",
]);

export const notifications = pgTable("notification", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  recipientUserId: text("recipient_user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  actorUserId: text("actor_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  kind: notificationKindEnum("kind").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull().default(""),
  linkPath: text("link_path").notNull().default(""),
  proposalId: uuid("proposal_id").references(() => proposals.id, {
    onDelete: "cascade",
  }),
  reviewId: uuid("review_id").references(() => proposalReviews.id, {
    onDelete: "cascade",
  }),
  commentId: uuid("comment_id").references(() => proposalReviewComments.id, {
    onDelete: "set null",
  }),
  emailSentAt: timestamp("email_sent_at"),
  emailError: text("email_error").notNull().default(""),
  readAt: timestamp("read_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => ({
  recipientUserIdIdx: index("notification_recipient_user_id_idx").on(t.recipientUserId),
  // BL-TENANT-AUDIT 2026-09 — leading org index (drizzle/0077).
  orgCreatedIdx: index("notification_org_created_idx").on(t.organizationId, t.createdAt),
}));

export type Notification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;
export type NotificationKind = (typeof notificationKindEnum.enumValues)[number];

// ─────────────────────────────────────────────────────────────────────
// BL-13 — Notification rules engine
//
// notification_rule:    the configurable rule itself
// notification_delivery: per-rule, per-recipient delivery + SLA tracking
//
// Distinct from `notification` above, which is the in-app inbox row.
// A single delivery may correspond to zero or one inbox rows depending
// on the channel (in_app fans out to `notification`; email/slack/teams
// go to the external system and update sent_at on the delivery row).
// ─────────────────────────────────────────────────────────────────────

export const notificationTriggerEventKindEnum = pgEnum(
  "notification_trigger_event_kind",
  [
    "opportunity_due_soon",
    "opportunity_advanced",
    "opportunity_no_bid",
    "opportunity_won",
    "opportunity_lost",
    "proposal_created",
    "proposal_advanced",
    // BL-NAV-LIFECYCLE 6a — a submission recorded on the Deliver tab (drizzle/0177).
    "proposal_submitted",
    // BL-NAV-LIFECYCLE 6c — a reply to a submission arrived at the opportunity's address (drizzle/0179).
    "submission_reply_received",
    "proposal_section_overdue",
    "review_request_pending",
    "review_completed",
    "review_assignment_added",
    "compliance_overdue",
    "audit_anomaly",
    "membership_invited",
    "membership_disabled",
    "comment_mentioned",
    "opportunity_reviewed",
    "solicitation_role_assigned",
    "proposal_section_assigned",
    // BL-FB-X-COLOR-TEAM Slice 2 — reviewer reminder before a round's due date (migration 0095).
    "review_due_soon",
    // BL-FB-X-CRM Slice 2 — a customer contact's agreed next touch is due (migration 0099).
    "contact_touch_due",
    // BL-SCOUT-AMEND — SAM.gov posted an amendment or a document for a pursued opportunity (migration 0145).
    "solicitation_amended",
    // BL-NAV-LIFECYCLE 4a — someone is named to a role, or a colour team, on an opportunity's plan (migration 0159; default rule seeded by 0160).
    "plan_role_assigned",
    // BL-NAV-LIFECYCLE 4b-1 — a planned milestone on an opportunity's plan is 7, 3 or 1 days away; fired by the daily cron to its owner (migration 0161; default rule seeded by 0162).
    "milestone_due_soon",
  ],
);

export const notificationRecipientStrategyEnum = pgEnum(
  "notification_recipient_strategy",
  ["specific_users", "role_based", "formula", "mentioned_in_payload"],
);

export const notificationChannelEnum = pgEnum("notification_channel", [
  "in_app",
  "email",
  "slack",
  "teams",
]);

export const notificationFrequencyEnum = pgEnum("notification_frequency", [
  "immediate",
  "batched_daily",
  "batched_weekly",
]);

export const notificationRules = pgTable(
  "notification_rule",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    triggerEventKind: notificationTriggerEventKindEnum(
      "trigger_event_kind",
    ).notNull(),
    /** Additional filtering on the trigger payload. Empty object = match all. */
    matchFilter: jsonb("match_filter")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    recipientStrategy: notificationRecipientStrategyEnum(
      "recipient_strategy",
    ).notNull(),
    /**
     * Shape depends on recipientStrategy:
     *   specific_users: { userIds: string[] }
     *   role_based:     { roles: Role[] }
     *   formula:        { kind: "proposal_owner" | "opportunity_owner"
     *                          | "capture_mgr" | "pricing_lead" | "section_author" }
     */
    recipientConfig: jsonb("recipient_config")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    channels: notificationChannelEnum("channels")
      .array()
      .notNull()
      .default(sql`ARRAY['in_app']::notification_channel[]`),
    frequency: notificationFrequencyEnum("frequency")
      .notNull()
      .default("immediate"),
    /** Seconds to wait for acknowledgement before flagging breach. NULL = no SLA. */
    slaSeconds: integer("sla_seconds"),
    /**
     * Fallback recipient when the SLA breaches. Same shape as the primary
     * recipient strategy, but stored as one jsonb blob:
     *   { strategy: <enum>, config: { ... } }
     * NULL = no escalation.
     */
    escalationStrategy: jsonb("escalation_strategy").$type<{
      strategy:
        | "specific_users"
        | "role_based"
        | "formula"
        | "mentioned_in_payload";
      config: Record<string, unknown>;
    } | null>(),
    active: boolean("active").notNull().default(true),
    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    orgActiveIdx: index("notification_rule_org_active_idx").on(
      t.organizationId,
      t.active,
    ),
    orgEventIdx: index("notification_rule_org_event_idx").on(
      t.organizationId,
      t.triggerEventKind,
    ),
  }),
);

export const notificationDeliveries = pgTable(
  "notification_delivery",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Denormalized for tenant-isolation enforcement at the query layer. */
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    ruleId: uuid("rule_id")
      .notNull()
      .references(() => notificationRules.id, { onDelete: "cascade" }),
    /** Denormalized so we can filter by event kind without joining the rule. */
    triggerEventKind: notificationTriggerEventKindEnum(
      "trigger_event_kind",
    ).notNull(),
    /** The payload that fired the rule (opportunityId, proposalId, etc.). */
    triggerPayload: jsonb("trigger_payload")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    /**
     * Resolved at dispatch time from the rule's recipientStrategy. NULL for
     * batched-pending rows (will be set when the batch materializes).
     */
    recipientUserId: text("recipient_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    channel: notificationChannelEnum("channel").notNull(),
    sentAt: timestamp("sent_at"),
    ackedAt: timestamp("acked_at"),
    slaBreachedAt: timestamp("sla_breached_at"),
    escalatedAt: timestamp("escalated_at"),
    error: text("error").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    orgRuleIdx: index("notification_delivery_org_rule_idx").on(
      t.organizationId,
      t.ruleId,
      t.createdAt,
    ),
    recipientIdx: index("notification_delivery_recipient_idx").on(
      t.recipientUserId,
      t.createdAt,
    ),
    // Cron query (BL-13 Phase D): scan for unacked deliveries past SLA.
    // Mirrors the partial index in drizzle/0039_notification_rules.sql.
    slaPendingIdx: index("notification_delivery_sla_pending_idx")
      .on(t.organizationId, t.sentAt)
      .where(sql`"acked_at" IS NULL AND "sla_breached_at" IS NULL`),
  }),
);

export type NotificationRule = typeof notificationRules.$inferSelect;
export type NewNotificationRule = typeof notificationRules.$inferInsert;
export type NotificationDelivery = typeof notificationDeliveries.$inferSelect;
export type NewNotificationDelivery = typeof notificationDeliveries.$inferInsert;
export type NotificationTriggerEventKind =
  (typeof notificationTriggerEventKindEnum.enumValues)[number];
export type NotificationRecipientStrategy =
  (typeof notificationRecipientStrategyEnum.enumValues)[number];
export type NotificationChannel = (typeof notificationChannelEnum.enumValues)[number];
export type NotificationFrequency =
  (typeof notificationFrequencyEnum.enumValues)[number];

export const proposalOutcomeTypeEnum = pgEnum("proposal_outcome_type", [
  "won",
  "lost",
  "no_bid",
  "withdrawn",
]);

export const proposalOutcomeReasonEnum = pgEnum("proposal_outcome_reason", [
  "price",
  "technical",
  "past_performance",
  "management",
  "relationship",
  "schedule",
  "requirements_fit",
  "competition",
  "compliance_gap",
  "other",
]);

export const proposalDebriefStatusEnum = pgEnum("proposal_debrief_status", [
  "not_requested",
  "requested",
  "scheduled",
  "held",
  "declined_by_govt",
  "not_offered",
  "waived",
]);

export const proposalDebriefFormatEnum = pgEnum("proposal_debrief_format", [
  "written",
  "oral",
  "both",
  "unknown",
]);

export const proposalOutcomes = pgTable("proposal_outcome", {
  id: uuid("id").primaryKey().defaultRandom(),
  proposalId: uuid("proposal_id")
    .notNull()
    .unique()
    .references(() => proposals.id, { onDelete: "cascade" }),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  outcomeType: proposalOutcomeTypeEnum("outcome_type").notNull(),
  awardValue: text("award_value").notNull().default(""),
  decisionDate: timestamp("decision_date", { mode: "date" }),
  reasons: text("reasons")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  summary: text("summary").notNull().default(""),
  lessonsLearned: text("lessons_learned").notNull().default(""),
  followUpActions: text("follow_up_actions").notNull().default(""),
  awardedToCompetitor: text("awarded_to_competitor").notNull().default(""),
  createdByUserId: text("created_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  // BL-TENANT-AUDIT 2026-09 — leading org index (drizzle/0077).
  organizationIdIdx: index("proposal_outcome_org_updated_idx").on(t.organizationId, t.updatedAt),
}));

export const proposalDebriefs = pgTable("proposal_debrief", {
  id: uuid("id").primaryKey().defaultRandom(),
  proposalId: uuid("proposal_id")
    .notNull()
    .unique()
    .references(() => proposals.id, { onDelete: "cascade" }),
  outcomeId: uuid("outcome_id").references(() => proposalOutcomes.id, {
    onDelete: "set null",
  }),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  status: proposalDebriefStatusEnum("status").notNull().default("not_requested"),
  format: proposalDebriefFormatEnum("format").notNull().default("unknown"),
  requestedAt: timestamp("requested_at", { mode: "date" }),
  scheduledFor: timestamp("scheduled_for", { mode: "date" }),
  heldOn: timestamp("held_on", { mode: "date" }),
  governmentAttendees: text("government_attendees").notNull().default(""),
  ourAttendees: text("our_attendees").notNull().default(""),
  strengths: text("strengths").notNull().default(""),
  weaknesses: text("weaknesses").notNull().default(""),
  improvements: text("improvements").notNull().default(""),
  pastPerformanceCitation: text("past_performance_citation")
    .notNull()
    .default(""),
  notes: text("notes").notNull().default(""),
  createdByUserId: text("created_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  // BL-TENANT-AUDIT 2026-09 — leading org index (drizzle/0077).
  organizationIdIdx: index("proposal_debrief_organization_id_idx").on(t.organizationId, t.updatedAt),
}));

export type ProposalOutcome = typeof proposalOutcomes.$inferSelect;
export type NewProposalOutcome = typeof proposalOutcomes.$inferInsert;
export type ProposalOutcomeType =
  (typeof proposalOutcomeTypeEnum.enumValues)[number];
export type ProposalOutcomeReason =
  (typeof proposalOutcomeReasonEnum.enumValues)[number];
export type ProposalDebrief = typeof proposalDebriefs.$inferSelect;
export type NewProposalDebrief = typeof proposalDebriefs.$inferInsert;
export type ProposalDebriefStatus =
  (typeof proposalDebriefStatusEnum.enumValues)[number];
export type ProposalDebriefFormat =
  (typeof proposalDebriefFormatEnum.enumValues)[number];

/**
 * Phase 14f — proposal-vs-winner analysis.
 *
 * After a loss with awardedToCompetitor set + a debrief, the AI
 * compares our submission to what we know about the winner and
 * stores a structured side-by-side. Read once, render the panel,
 * and re-run when new debrief details arrive.
 *
 * One row per proposal — re-runs UPDATE in place.
 */
export const proposalWinnerAnalyses = pgTable(
  "proposal_winner_analysis",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    proposalId: uuid("proposal_id")
      .notNull()
      .unique()
      .references(() => proposals.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    competitorName: text("competitor_name").notNull().default(""),
    /** AI-summarized profile of the winner — past performance, vehicles, agencies, scale. */
    winnerProfileSummary: text("winner_profile_summary").notNull().default(""),
    /** Concrete capability or evidence gaps the AI judges contributed to the loss. */
    gapsWeHad: text("gaps_we_had").notNull().default(""),
    /** Strengths in our submission the debrief didn't credit — useful for protests / future bids. */
    ourStrengthsUnrecognized: text("our_strengths_unrecognized")
      .notNull()
      .default(""),
    /** Specific actions the team should take before the next bid against this competitor. */
    recommendations: text("recommendations").notNull().default(""),
    /** USAspending evidence rows the AI was shown — JSON array of competitor awards. */
    sourceUsaspending: jsonb("source_usaspending")
      .$type<
        {
          piid: string;
          agency: string;
          value: string;
          periodStart: string;
          periodEnd: string;
          description: string;
        }[]
      >()
      .notNull()
      .default(sql`'[]'::jsonb`),
    model: text("model").notNull().default(""),
    stubbed: boolean("stubbed").notNull().default(false),
    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    // BL-TENANT-AUDIT 2026-09 — leading org index (drizzle/0077).
    organizationIdIdx: index("proposal_winner_analysis_organization_id_idx").on(t.organizationId),
  }),
);

export type ProposalWinnerAnalysis =
  typeof proposalWinnerAnalyses.$inferSelect;
export type NewProposalWinnerAnalysis =
  typeof proposalWinnerAnalyses.$inferInsert;

// BL-FB-WIN-PROTEST — protest viability check.
export const protestRiskTierEnum = pgEnum("protest_risk_tier", [
  "none",
  "weak",
  "colorable",
  "strong",
]);

export type ProtestGround = {
  groundType: string;
  description: string;
  strength: "weak" | "colorable" | "strong";
  controllingCases: Array<{
    citation: string;
    holding: string;
    relevance: string;
  }>;
};

export const proposalProtestChecks = pgTable("proposal_protest_check", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  proposalId: uuid("proposal_id")
    .unique()
    .notNull()
    .references(() => proposals.id, { onDelete: "cascade" }),
  riskTier: protestRiskTierEnum("risk_tier").notNull().default("none"),
  summary: text("summary").notNull().default(""),
  grounds: jsonb("grounds")
    .$type<ProtestGround[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),
  model: text("model").notNull().default(""),
  stubbed: boolean("stubbed").notNull().default(false),
  createdByUserId: text("created_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  // timestamptz in drizzle/0069 (BL-TENANT-DRIFT mirror).
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  // drizzle/0069 (BL-TENANT-DRIFT mirror).
  orgIdx: index("protest_check_org_idx").on(t.organizationId, t.createdAt),
}));

export type ProposalProtestCheck = typeof proposalProtestChecks.$inferSelect;
export type NewProposalProtestCheck =
  typeof proposalProtestChecks.$inferInsert;
export type ProtestRiskTier =
  (typeof protestRiskTierEnum.enumValues)[number];

/**
 * Templates can be either:
 *   - "docx": user uploads a real Word template (header, footer,
 *     graphics, cover page, TOC, page numbers all baked into the
 *     .docx). Variables substitute via docxtemplater on render.
 *     This is the v2 / preferred path.
 *   - "html": legacy HTML/CSS rendered through the PDF pipeline.
 *     Kept for backwards-compat; new templates default to docx.
 */
export const proposalTemplateKindEnum = pgEnum("proposal_template_kind", [
  "html",
  "docx",
]);

export const proposalTemplates = pgTable("proposal_template", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  isDefault: boolean("is_default").notNull().default(false),
  archivedAt: timestamp("archived_at"),

  kind: proposalTemplateKindEnum("kind").notNull().default("html"),

  // === HTML/CSS path (legacy) ===
  // Kept for templates created before the docx pipeline. New templates
  // should pick `kind: "docx"` and leave these empty.
  coverHtml: text("cover_html").notNull().default(""),
  headerHtml: text("header_html").notNull().default(""),
  footerHtml: text("footer_html").notNull().default(""),
  pageCss: text("page_css").notNull().default(""),

  // === DOCX path (preferred) ===
  // Storage path of the uploaded .docx, plus original filename + size
  // for display. variablesDetected lists the {placeholder} names we
  // pulled from the document on upload — surfaced in the UI as a
  // "variables found" check so the user knows what'll be substituted.
  docxStoragePath: text("docx_storage_path").notNull().default(""),
  docxFileName: text("docx_file_name").notNull().default(""),
  docxFileSize: integer("docx_file_size").notNull().default(0),
  docxUploadedAt: timestamp("docx_uploaded_at"),
  variablesDetected: jsonb("variables_detected")
    .$type<string[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),

  // Section seed list — array of { kind, title, ordering }
  sectionSeed: jsonb("section_seed")
    .$type<TemplateSectionSeed[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),

  // Branding tokens (still useful for HTML kind + PDF wrapper).
  brandPrimary: text("brand_primary").notNull().default("#2DD4BF"),
  brandAccent: text("brand_accent").notNull().default("#EC4899"),
  fontDisplay: text("font_display").notNull().default("Inter"),
  fontBody: text("font_body").notNull().default("Inter"),
  logoUrl: text("logo_url").notNull().default(""),

  createdByUserId: text("created_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  // BL-TENANT-AUDIT 2026-09 — leading org index (drizzle/0077).
  organizationIdIdx: index("proposal_template_organization_id_idx").on(t.organizationId, t.isDefault),
}));

export type ProposalTemplateKind =
  (typeof proposalTemplateKindEnum.enumValues)[number];

export type TemplateSectionSeed = {
  kind: ProposalSectionKind;
  title: string;
  ordering: number;
  pageLimit?: number | null;
};

export type ProposalTemplate = typeof proposalTemplates.$inferSelect;
export type NewProposalTemplate = typeof proposalTemplates.$inferInsert;

export const proposalPdfRenders = pgTable("proposal_pdf_render", {
  id: uuid("id").primaryKey().defaultRandom(),
  proposalId: uuid("proposal_id")
    .notNull()
    .references(() => proposals.id, { onDelete: "cascade" }),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  templateId: uuid("template_id").references(() => proposalTemplates.id, {
    onDelete: "set null",
  }),
  renderedByUserId: text("rendered_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  /** Where the rendered artifact lives (R2 object key, or "stub:<id>" for stub mode). */
  storagePath: text("storage_path").notNull(),
  /** "pdf" for live renders, "html" for stub-mode renders. */
  contentType: text("content_type").notNull().default("pdf"),
  byteSize: integer("byte_size").notNull().default(0),
  pageCount: integer("page_count").notNull().default(0),
  /** Provider that produced this render: "browserless" / "stub". */
  provider: text("provider").notNull().default("stub"),
  /** Optional URL stored at render time (signed URL or public path). Used for download. */
  downloadUrl: text("download_url").notNull().default(""),
  expiresAt: timestamp("expires_at"),
  renderedAt: timestamp("rendered_at").notNull().defaultNow(),
}, (t) => ({
  // BL-TENANT-AUDIT 2026-09 — leading org index (drizzle/0077).
  organizationIdIdx: index("proposal_pdf_render_organization_id_idx").on(t.organizationId, t.proposalId),
}));

export type ProposalPdfRender = typeof proposalPdfRenders.$inferSelect;
export type NewProposalPdfRender = typeof proposalPdfRenders.$inferInsert;

/**
 * BL-NAV-LIFECYCLE 6a — Deliver's submission record (drizzle/0177). One
 * row per submission of a proposal: how, to whom, by whom, when, a kept
 * copy and SHA-256 of each file, and the colour-team sign-off as it stood.
 */
export const proposalSubmissionMethodEnum = pgEnum("proposal_submission_method", [
  "portal_email",
  "own_email",
  "government_portal",
  "other",
]);

export const proposalSubmissionStatusEnum = pgEnum("proposal_submission_status", [
  "draft",
  "sending",
  "sent",
  "failed",
  "recorded",
]);

/** One file of a submission (`proposal_submission.files`): the kept copy under org/{org}/submission/{id}/. */
export type ProposalSubmissionFile = {
  renderId: string | null;
  fileName: string;
  storagePath: string;
  contentType: string;
  byteSize: number;
  sha256: string;
};

export const proposalSubmissions = pgTable(
  "proposal_submission",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    method: proposalSubmissionMethodEnum("method").notNull(),
    status: proposalSubmissionStatusEnum("status").notNull().default("draft"),
    recipientsTo: jsonb("recipients_to").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    recipientsCc: jsonb("recipients_cc").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    subject: text("subject").notNull().default(""),
    body: text("body").notNull().default(""),
    fromAddress: text("from_address").notNull().default(""),
    replyAddress: text("reply_address").notNull().default(""),
    messageId: text("message_id").notNull().default(""),
    note: text("note").notNull().default(""),
    error: text("error").notNull().default(""),
    files: jsonb("files").$type<ProposalSubmissionFile[]>().notNull().default(sql`'[]'::jsonb`),
    /** The sign-off gate as it stood (`SignoffSnapshot`, src/lib/deliver-logic.ts). */
    signoff: jsonb("signoff").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    overrideReason: text("override_reason").notNull().default(""),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    sentByUserId: text("sent_by_user_id").references(() => users.id, { onDelete: "set null" }),
    /** BL-NAV-LIFECYCLE 6d-1 — set on an answer to a reply (drizzle/0180): the inbound message it answers. Such a row is not a submission. */
    inReplyToEmailId: uuid("in_reply_to_email_id").references((): AnyPgColumn => inboundEmails.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgOpportunityIdx: index("proposal_submission_org_opportunity_idx").on(t.organizationId, t.opportunityId, t.createdAt),
  }),
);

export type ProposalSubmission = typeof proposalSubmissions.$inferSelect;

export const solicitationParseStatusEnum = pgEnum("solicitation_parse_status", [
  "uploaded",
  "parsing",
  "parsed",
  "failed",
]);

export const solicitationTypeEnum = pgEnum("solicitation_type", [
  "rfp",
  "rfi",
  "rfq",
  "sources_sought",
  "other",
]);

// BL-FB-SOL-BUNDLE — companion document types within a solicitation bundle.
export const solicitationDocumentTypeEnum = pgEnum(
  "solicitation_document_type",
  // BL-STAB-3 (drizzle/0181) — "qa", "pricing" and "form": contracting
  // officer Q&A, pricing sheets and forms. Pricing sheets and forms are
  // stored and readable but never swept for requirements; a Q&A file is
  // read into `solicitation_qa`.
  ["rfp", "pws", "sow", "cdrl", "j_attachment", "amendment", "other", "qa", "pricing", "form"],
);

export const solicitations = pgTable("solicitation", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  title: text("title").notNull().default(""),
  agency: text("agency").notNull().default(""),
  office: text("office").notNull().default(""),
  type: solicitationTypeEnum("type").notNull().default("other"),
  solicitationNumber: text("solicitation_number").notNull().default(""),
  noticeId: text("notice_id").notNull().default(""),
  naicsCode: text("naics_code").notNull().default(""),
  setAside: text("set_aside").notNull().default(""),
  responseDueDate: timestamp("response_due_date", { mode: "date" }),
  postedDate: timestamp("posted_date", { mode: "date" }),
  source: text("source").notNull().default("uploaded"),

  // BL-FB-SOL-AMEND-DIFF — amendment relationship. Child amendments
  // point at the original solicitation; cascade-delete keeps the tree
  // clean. `amendmentNumber` is free text ("0001", "A-1", "Mod 3").
  parentSolicitationId: uuid("parent_solicitation_id").references(
    (): AnyPgColumn => solicitations.id,
    { onDelete: "cascade" },
  ),
  amendmentNumber: text("amendment_number").notNull().default(""),

  // File metadata
  fileName: text("file_name").notNull().default(""),
  fileSize: integer("file_size").notNull().default(0),
  contentType: text("content_type").notNull().default(""),
  storagePath: text("storage_path").notNull().default(""),

  // Parsing state
  parseStatus: solicitationParseStatusEnum("parse_status")
    .notNull()
    .default("uploaded"),
  parseError: text("parse_error").notNull().default(""),
  rawText: text("raw_text").notNull().default(""),

  // AI-extracted summaries
  sectionLSummary: text("section_l_summary").notNull().default(""),
  sectionMSummary: text("section_m_summary").notNull().default(""),
  // BL-FB-SOL-BUNDLE: extended with optional sourceDocId when a companion
  // document's requirements are merged in via the bundle mechanism.
  extractedRequirements: jsonb("extracted_requirements")
    .$type<SolicitationRequirement[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),

  // Link to created opportunity, if converted
  opportunityId: uuid("opportunity_id").references(() => opportunities.id, {
    onDelete: "set null",
  }),
  // BL-ACCESS-REQUEST phase 3b — the file is open to the opportunity's partner users (drizzle/0203).
  sharedWithPartners: boolean("shared_with_partners").notNull().default(false),

  uploadedByUserId: text("uploaded_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  // BL-FB-SOL-CALENDAR — AI-extracted key milestones beyond the single
  // responseDueDate field. Each entry carries a human-readable label, an
  // ISO date, and a type tag so the timeline can apply per-type styling.
  keyDates: jsonb("key_dates")
    .$type<SolicitationKeyDate[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),
  // BL-FB-SOL-QA — when the SAM.gov notice was last checked for Q&A and
  // the attachment links already read, so a poll downloads only what is
  // new (drizzle/0093).
  qaCheckedAt: timestamp("qa_checked_at", { withTimezone: true }),
  /** BL-STAB-7d — the daily Q&A check's last attempt (answered or not); the queue rotates on it. */
  qaAttemptedAt: timestamp("qa_attempted_at", { withTimezone: true }),
  qaSeenLinks: jsonb("qa_seen_links").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  // BL-AIX Phase 0d — how much of the document the requirement sweep read
  // (drizzle/0114); the solicitation page warns when it fell short.
  extractionCoverage: jsonb("extraction_coverage")
    .$type<import("@/lib/extraction-coverage").ExtractionCoverage>()
    .notNull()
    .default(sql`'{}'::jsonb`),
  // BL-AIX Phase 2b — Sections L and M as structured data (drizzle/0123).
  lmStructure: jsonb("lm_structure")
    .$type<import("@/lib/solicitation-lm").LmStructure>()
    .notNull()
    .default(sql`'{}'::jsonb`),
  // BL-EXTRACT-FIELDS — the rest of the opportunity form's fields as the
  // document states them (drizzle/0201); `detailsFrom()` reads it.
  extractedDetails: jsonb("extracted_details")
    .$type<Partial<import("@/lib/solicitation-details").SolicitationDetails>>()
    .notNull()
    .default(sql`'{}'::jsonb`),

  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  // BL-FB-SOL-AMEND-DIFF — speeds up "list amendments for this parent"
  // and "list ancestors of this amendment" lookups.
  parentIdx: index("solicitation_parent_idx").on(t.parentSolicitationId),
  // BL-TENANT-AUDIT 2026-09 — leading org index (drizzle/0077); the
  // intake loaders read solicitations by org, newest first.
  orgCreatedIdx: index("solicitation_org_created_idx").on(t.organizationId, t.createdAt),
}));

export type Solicitation = typeof solicitations.$inferSelect;
export type NewSolicitation = typeof solicitations.$inferInsert;
export type SolicitationParseStatus =
  (typeof solicitationParseStatusEnum.enumValues)[number];
export type SolicitationType =
  (typeof solicitationTypeEnum.enumValues)[number];

// Shared requirement shape for both solicitations.extractedRequirements
// and solicitationDocuments.extractedRequirements. The optional sourceDocId
// is set on bundle-document requirements after they roll up to the parent.
export type SolicitationRequirement = {
  kind: "shall" | "should" | "may";
  text: string;
  ref: string;
  sourceDocId?: string;
};

// BL-FB-SOL-CALENDAR — a single AI-extracted key milestone date.
export type SolicitationKeyDate = {
  label: string;
  isoDate: string;
  type:
    | "qa_cutoff"
    | "site_visit"
    | "final_rfp"
    | "proposal_due"
    | "oral_presentation"
    | "expected_award"
    | "debrief_window"
    | "protest_window"
    | "other";
};

// BL-FB-SOL-QA — a contracting officer's answer to an industry question,
// read from a SAM.gov Q&A attachment, the notice description, or pasted
// by the team. `affectedRefs` are the requirement references the answer
// refines, matched at ingest; `dedupeKey` keeps a re-poll from storing
// the same pair twice. Every row carries organization_id (drizzle/0093).
export type SolicitationQaSource = "attachment" | "description" | "manual";

export const solicitationQa = pgTable(
  "solicitation_qa",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    solicitationId: uuid("solicitation_id")
      .notNull()
      .references(() => solicitations.id, { onDelete: "cascade" }),
    source: text("source").$type<SolicitationQaSource>().notNull().default("manual"),
    /** The attachment's file name or "notice description"; "pasted" for manual entries. */
    sourceRef: text("source_ref").notNull().default(""),
    ordinal: integer("ordinal").notNull().default(0),
    question: text("question").notNull().default(""),
    answer: text("answer").notNull(),
    affectedRefs: jsonb("affected_refs").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    dedupeKey: text("dedupe_key").notNull().default(""),
    postedAt: timestamp("posted_at", { withTimezone: true }),
    addedByUserId: text("added_by_user_id").references(() => users.id, { onDelete: "set null" }),
    /** BL-STAB-3 — the companion document (type "qa") these answers were read from; they are removed with it. */
    sourceDocumentId: uuid("source_document_id").references((): AnyPgColumn => solicitationDocuments.id, { onDelete: "cascade" }),
    // BL-STAB-5b (drizzle/0227) — what the response should change because
    // of this answer ("" none or not asked yet), when it was written, and
    // whether the pair was read by the AI rather than by the rules.
    suggestion: text("suggestion").notNull().default(""),
    suggestedAt: timestamp("suggested_at", { withTimezone: true }),
    readByAi: boolean("read_by_ai").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgSolicitationIdx: index("solicitation_qa_org_solicitation_idx").on(t.organizationId, t.solicitationId),
    sourceDocumentIdx: index("solicitation_qa_source_document_idx").on(t.sourceDocumentId),
    dedupeIdx: uniqueIndex("solicitation_qa_dedupe_idx").on(t.solicitationId, t.dedupeKey),
  }),
);

export type SolicitationQa = typeof solicitationQa.$inferSelect;

/**
 * BL-FB-SOL-BUNDLE — companion documents within a solicitation bundle.
 *
 * The primary RFP lives as the solicitation row itself. Additional
 * attachments (PWS, SOW, CDRLs, J-attachments) are stored here and
 * parsed independently. After each document parses, the parent
 * solicitation's extractedRequirements is recomputed as the deduped
 * union of the primary document's requirements plus all companion-
 * document requirements.
 */
export const solicitationDocuments = pgTable(
  "solicitation_document",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    solicitationId: uuid("solicitation_id")
      .notNull()
      .references(() => solicitations.id, { onDelete: "cascade" }),
    documentType: solicitationDocumentTypeEnum("document_type")
      .notNull()
      .default("other"),
    fileName: text("file_name").notNull().default(""),
    fileSize: integer("file_size").notNull().default(0),
    contentType: text("content_type").notNull().default(""),
    storagePath: text("storage_path").notNull().default(""),
    parseStatus: solicitationParseStatusEnum("parse_status")
      .notNull()
      .default("uploaded"),
    parseError: text("parse_error").notNull().default(""),
    rawText: text("raw_text").notNull().default(""),
    sectionLSummary: text("section_l_summary").notNull().default(""),
    sectionMSummary: text("section_m_summary").notNull().default(""),
    extractedRequirements: jsonb("extracted_requirements")
      .$type<SolicitationRequirement[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    // BL-AIX Phase 0d — how much of this document the sweep read (drizzle/0114).
    extractionCoverage: jsonb("extraction_coverage")
      .$type<import("@/lib/extraction-coverage").ExtractionCoverage>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    // BL-AIX Phase 2b — Sections L and M as structured data (drizzle/0123).
    lmStructure: jsonb("lm_structure")
      .$type<import("@/lib/solicitation-lm").LmStructure>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    sortOrder: integer("sort_order").notNull().default(0),
    // BL-ACCESS-REQUEST phase 3b — open to the opportunity's partner users (drizzle/0203).
    sharedWithPartners: boolean("shared_with_partners").notNull().default(false),
    // BL-FILE-ACCESS part 2a (drizzle/0213) — opens only for admins, the
    // pricing role, the opportunity's leads and the people named in
    // `file_access_grant`. Pricing documents are protected automatically.
    protected: boolean("protected").notNull().default(false),
    protectedAt: timestamp("protected_at", { withTimezone: true }),
    protectedByUserId: text("protected_by_user_id").references(() => users.id, { onDelete: "set null" }),
    uploadedByUserId: text("uploaded_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    // timestamptz in drizzle/0068 (BL-TENANT-DRIFT mirror).
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    solicitationIdx: index("sol_doc_solicitation_idx").on(t.solicitationId),
    orgCreatedIdx: index("sol_doc_org_created_idx").on(
      t.organizationId,
      t.createdAt,
    ),
  }),
);

export type SolicitationDocument = typeof solicitationDocuments.$inferSelect;
export type NewSolicitationDocument =
  typeof solicitationDocuments.$inferInsert;
export type SolicitationDocumentType =
  (typeof solicitationDocumentTypeEnum.enumValues)[number];

/**
 * Per-solicitation team roles. Distinct from the org-level membership
 * role (admin/capture/proposal/etc.) — these describe what a person
 * does on THIS specific solicitation. A user can hold multiple
 * solicitation roles on the same solicitation.
 */
export const solicitationRoleEnum = pgEnum("solicitation_role", [
  "capture_lead",
  "proposal_manager",
  "technical_lead",
  "pricing_lead",
  "compliance_reviewer",
  "color_team_reviewer",
  "subject_matter_expert",
  "contributor",
  "observer",
]);

/**
 * Phase 13a: solicitation team assignments.
 *
 * Capture managers assemble a team per solicitation — capture lead,
 * tech lead, pricing lead, reviewers, SMEs. Each row links a user to
 * a solicitation with a role and optional notes.
 *
 * Composite primary key on (solicitation_id, user_id, role) so the
 * same user can hold multiple roles on one solicitation but not the
 * same role twice.
 */
export const solicitationAssignments = pgTable(
  "solicitation_assignment",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    solicitationId: uuid("solicitation_id")
      .notNull()
      .references(() => solicitations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: solicitationRoleEnum("role").notNull(),
    notes: text("notes").notNull().default(""),
    assignedByUserId: text("assigned_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    assignedAt: timestamp("assigned_at").notNull().defaultNow(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.solicitationId, t.userId, t.role] }),
    // BL-TENANT-AUDIT 2026-09 — leading org index (drizzle/0077).
    organizationIdIdx: index("solicitation_assignment_organization_id_idx").on(t.organizationId),
    // drizzle/0024 (BL-TENANT-DRIFT mirror).
    solicitationIdx: index("solicitation_assignment_solicitation_id_idx").on(t.solicitationId),
    userIdx: index("solicitation_assignment_user_id_idx").on(t.userId),
  }),
);

export type SolicitationAssignment =
  typeof solicitationAssignments.$inferSelect;
export type NewSolicitationAssignment =
  typeof solicitationAssignments.$inferInsert;
export type SolicitationRole =
  (typeof solicitationRoleEnum.enumValues)[number];

export const knowledgeKindEnum = pgEnum("knowledge_kind", [
  "capability",
  "past_performance",
  "personnel",
  "boilerplate",
]);

/**
 * Phase 14a — outcome-aware Brain.
 *
 * Each knowledge artifact (and the entries derived from it) carries
 * the proposal outcome the artifact came from. Lets the section
 * drafter prefer "won" content when retrieving via embeddings, and
 * lets the /knowledge-base UI filter by outcome.
 *
 * Default `none` covers entries that aren't tied to a proposal
 * outcome (manually authored boilerplate, historical capability
 * briefs uploaded as standalone artifacts, etc.).
 */
export const knowledgeOutcomeLabelEnum = pgEnum("knowledge_outcome_label", [
  "none",
  "won",
  "lost",
  "no_bid",
  "withdrawn",
]);

export type KnowledgeOutcomeLabel =
  (typeof knowledgeOutcomeLabelEnum.enumValues)[number];

/**
 * pgvector column (BL-TENANT-DRIFT). The JS side keeps the text form it
 * always had — reads parse JSON, writes cast `[…]::vector` in raw SQL —
 * so no call site changes. Declaring the real SQL type means drizzle-kit
 * sees `vector(1536)` rather than `text` and would no longer try to
 * convert the column if anyone ran a schema diff against a live DB.
 */
const vector1536 = customType<{ data: string; driverData: string }>({
  dataType() {
    return "vector(1536)";
  },
});

export const knowledgeEntries = pgTable("knowledge_entry", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  kind: knowledgeKindEnum("kind").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  tags: text("tags")
    .array()
    .notNull()
    .default(sql`ARRAY[]::text[]`),
  // Used for past_performance / personnel / capability metadata; opaque jsonb.
  metadata: jsonb("metadata")
    .$type<Record<string, string | number | boolean>>()
    .notNull()
    .default({}),
  // Light reuse counter — increments any time the entry is referenced from a
  // proposal section drafter / template. Keeps the autonomy ladder honest
  // about which assets actually get used.
  reuseCount: integer("reuse_count").notNull().default(0),
  // Phase 14a — outcome-aware Brain. Inherited from the source artifact
  // when promoted via the extraction queue; remains `none` for manually
  // authored entries until an admin tags them.
  outcomeLabel: knowledgeOutcomeLabelEnum("outcome_label")
    .notNull()
    .default("none"),
  // BL-10 Phase D-1 — quality score (0..1) + per-factor breakdown.
  // NULL until the entry has been scored. Phase D-2 wires automatic
  // scoring on create/update; today the columns exist for the helper
  // to populate when called.
  qualityScore: real("quality_score"),
  qualityScoreFactors: jsonb("quality_score_factors")
    .$type<Record<string, number>>()
    .notNull()
    .default({}),
  qualityScoredAt: timestamp("quality_scored_at"),
  // Phase 10f: real embedding for semantic Brain Suggest. `vector(1536)`
  // in SQL (drizzle/0023), text on the JS side — see `vector1536`. Same
  // provider/dim as the chunk table so we don't have to recreate the
  // column to swap.
  embedding: vector1536("embedding"),
  embeddedAt: timestamp("embedded_at"),
  // BL-AIP-4 — which provider / model produced the vector (drizzle/0081)
  // so the brain-index cron can re-embed stub or stale vectors.
  embeddingProvider: text("embedding_provider").notNull().default(""),
  embeddingModel: text("embedding_model").notNull().default(""),
  archivedAt: timestamp("archived_at"),
  createdByUserId: text("created_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  organizationIdIdx: index("knowledge_entry_organization_id_idx").on(t.organizationId),
  // drizzle/0026 (BL-TENANT-DRIFT mirror).
  outcomeLabelIdx: index("knowledge_entry_outcome_label_idx").on(t.outcomeLabel),
  // drizzle/0023 created an IVFFlat cosine index; drizzle/0082 (BL-AIP-4)
  // dropped it and built this HNSW one. Org-blind by nature, which is
  // why every `<=>` query must filter organization_id.
  embeddingHnswIdx: index("knowledge_entry_embedding_hnsw_idx")
    .using("hnsw", t.embedding.op("vector_cosine_ops"))
    .with({ m: 16, ef_construction: 64 }),
  // BL-AIP-4b (drizzle/0084) — full-text half of hybrid Brain search.
  textTsvIdx: index("knowledge_entry_text_tsv_idx").using(
    "gin",
    sql`to_tsvector('english', ${t.title} || ' ' || ${t.body})`,
  ),
}));

export type KnowledgeEntry = typeof knowledgeEntries.$inferSelect;
export type NewKnowledgeEntry = typeof knowledgeEntries.$inferInsert;
export type KnowledgeKind = (typeof knowledgeKindEnum.enumValues)[number];

/**
 * BL-FB-GEN-BLOCKS — version history of a knowledge entry (drizzle/0090).
 * One row per saved state of title / body / tags, numbered from 1; the
 * entry row itself holds the current state. Restoring writes the entry
 * back and appends a new row. Every row carries organization_id.
 */
export const knowledgeEntryVersions = pgTable(
  "knowledge_entry_version",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    entryId: uuid("entry_id")
      .notNull()
      .references(() => knowledgeEntries.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    title: text("title").notNull().default(""),
    body: text("body").notNull().default(""),
    tags: text("tags").array().notNull().default(sql`ARRAY[]::text[]`),
    changeNote: text("change_note").notNull().default(""),
    wordsAdded: integer("words_added").notNull().default(0),
    wordsRemoved: integer("words_removed").notNull().default(0),
    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    entryVersionUq: uniqueIndex("knowledge_entry_version_entry_version_uq").on(t.entryId, t.version),
    orgEntryIdx: index("knowledge_entry_version_org_entry_idx").on(t.organizationId, t.entryId),
  }),
);

export type KnowledgeEntryVersion = typeof knowledgeEntryVersions.$inferSelect;

/**
 * Knowledge artifacts — the raw corpus the FORGE Brain reads to build
 * its intelligence. Anything that gives historical context about the
 * organization belongs here: old proposals, RFPs we responded to,
 * contracts, debriefs, CPARS reports, capability briefs, resumes,
 * brochures, white papers, customer emails, technical specs, notes.
 *
 * Derived structured knowledge (knowledgeEntries) extracts from
 * artifacts. The artifact is the receipt; the entry is the polished
 * output. knowledgeEntries.sourceArtifactId carries the provenance
 * link so every derived entry can trace back to its origin.
 */
export const knowledgeArtifactKindEnum = pgEnum("knowledge_artifact_kind", [
  "proposal",
  "rfp",
  "contract",
  "cpars",
  "debrief",
  "capability_brief",
  "resume",
  "brochure",
  "whitepaper",
  "email",
  "note",
  "image",
  "spreadsheet",
  "deck",
  "other",
]);

export const knowledgeArtifactSourceEnum = pgEnum("knowledge_artifact_source", [
  "uploaded",
  "mined_from_proposal",
  "inbound_email",
  "imported",
]);

export const knowledgeArtifactStatusEnum = pgEnum("knowledge_artifact_status", [
  "uploaded",
  "extracting_text",
  "indexed",
  "failed",
]);

export const knowledgeArtifacts = pgTable("knowledge_artifact", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  kind: knowledgeArtifactKindEnum("kind").notNull().default("other"),
  source: knowledgeArtifactSourceEnum("source").notNull().default("uploaded"),
  title: text("title").notNull().default(""),
  // Free-form tags chosen by the user OR proposed by the AI on ingest.
  tags: text("tags")
    .array()
    .notNull()
    .default(sql`ARRAY[]::text[]`),
  // File metadata — null for artifacts created from inline pastes.
  fileName: text("file_name").notNull().default(""),
  fileSize: integer("file_size").notNull().default(0),
  contentType: text("content_type").notNull().default(""),
  storagePath: text("storage_path").notNull().default(""),
  // Extracted plain text from the file. Capped at 500 KB on insert.
  rawText: text("raw_text").notNull().default(""),
  status: knowledgeArtifactStatusEnum("status").notNull().default("uploaded"),
  statusError: text("status_error").notNull().default(""),
  // Set when text extraction completes; later set when chunks are
  // embedded once the embeddings ladder ships.
  indexedAt: timestamp("indexed_at"),
  // Phase 14a — outcome-aware Brain. For artifacts harvested from a
  // submitted proposal (source='mined_from_proposal'), this gets set
  // to the proposal's outcome when the outcome is recorded. Defaults
  // to 'none' for everything else.
  outcomeLabel: knowledgeOutcomeLabelEnum("outcome_label")
    .notNull()
    .default("none"),
  // Opaque metadata: ai-suggested kind, ai-suggested tags, source URL,
  // page count, etc.
  metadata: jsonb("metadata")
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  // BL-10 Phase B-1 — classifier output captured at extraction time,
  // separate from `kind` (which is the applied value). Surfaces in
  // the artifact row UI as an "AI suggests: <X>" pill when the
  // suggestion differs from the current kind.
  aiSuggestedKind: knowledgeArtifactKindEnum("ai_suggested_kind"),
  aiClassificationConfidence: real("ai_classification_confidence"),
  aiClassificationReasoning: text("ai_classification_reasoning")
    .notNull()
    .default(""),
  uploadedByUserId: text("uploaded_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  archivedAt: timestamp("archived_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => ({
  organizationIdIdx: index("knowledge_artifact_organization_id_idx").on(t.organizationId),
  // drizzle/0026 (BL-TENANT-DRIFT mirror).
  outcomeLabelIdx: index("knowledge_artifact_outcome_label_idx").on(t.outcomeLabel),
  // drizzle/0029 — one harvested artifact per proposal per org; partial so
  // uploaded artifacts (no proposalId) are unconstrained.
  proposalHarvestUnique: uniqueIndex("knowledge_artifact_proposal_harvest_unique")
    .on(t.organizationId, sql`((${t.metadata} ->> 'proposalId'))`)
    .where(sql`${t.source} = 'mined_from_proposal'`),
}));

export type KnowledgeArtifact = typeof knowledgeArtifacts.$inferSelect;
export type NewKnowledgeArtifact = typeof knowledgeArtifacts.$inferInsert;
export type KnowledgeArtifactKind =
  (typeof knowledgeArtifactKindEnum.enumValues)[number];
export type KnowledgeArtifactSource =
  (typeof knowledgeArtifactSourceEnum.enumValues)[number];
export type KnowledgeArtifactStatus =
  (typeof knowledgeArtifactStatusEnum.enumValues)[number];

/**
 * Phase 10c — Brain extraction pipeline.
 *
 * The Brain reads each knowledge_artifact and proposes structured
 * knowledge_entry candidates (capabilities, past performance, named
 * personnel, boilerplate). Candidates land in a review queue; the
 * user approves or rejects each one. Approved candidates are promoted
 * to knowledge_entry rows so the existing UI surfaces them.
 *
 * extraction_run captures one AI pass over an artifact (prompt
 * version, model, status, count) so we can re-run when a prompt
 * improves and see what changed.
 */
export const knowledgeExtractionRunStatusEnum = pgEnum(
  "knowledge_extraction_run_status",
  ["queued", "running", "completed", "failed"],
);

export const knowledgeExtractionDecisionEnum = pgEnum(
  "knowledge_extraction_decision",
  ["pending", "approved", "rejected", "merged"],
);

export const knowledgeExtractionRuns = pgTable("knowledge_extraction_run", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  artifactId: uuid("artifact_id")
    .notNull()
    .references(() => knowledgeArtifacts.id, { onDelete: "cascade" }),
  status: knowledgeExtractionRunStatusEnum("status")
    .notNull()
    .default("queued"),
  promptVersion: text("prompt_version").notNull().default("v1"),
  provider: text("provider").notNull().default(""),
  model: text("model").notNull().default(""),
  candidateCount: integer("candidate_count").notNull().default(0),
  errorMessage: text("error_message").notNull().default(""),
  startedAt: timestamp("started_at"),
  finishedAt: timestamp("finished_at"),
  startedByUserId: text("started_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => ({
  // BL-TENANT-AUDIT 2026-09 — leading org index (drizzle/0077).
  organizationIdIdx: index("knowledge_extraction_run_organization_id_idx").on(t.organizationId, t.artifactId),
}));

export const knowledgeExtractionCandidates = pgTable(
  "knowledge_extraction_candidate",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    runId: uuid("run_id")
      .notNull()
      .references(() => knowledgeExtractionRuns.id, { onDelete: "cascade" }),
    artifactId: uuid("artifact_id")
      .notNull()
      .references(() => knowledgeArtifacts.id, { onDelete: "cascade" }),
    // Mirrors knowledge_kind so approved candidates can be promoted
    // straight into knowledge_entry without translation.
    kind: knowledgeKindEnum("kind").notNull(),
    title: text("title").notNull().default(""),
    body: text("body").notNull().default(""),
    tags: text("tags")
      .array()
      .notNull()
      .default(sql`ARRAY[]::text[]`),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    // The slice of artifact text the AI used as evidence — surfaced in
    // the review UI so reviewers can verify before approving.
    sourceExcerpt: text("source_excerpt").notNull().default(""),
    decision: knowledgeExtractionDecisionEnum("decision")
      .notNull()
      .default("pending"),
    decidedByUserId: text("decided_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    decidedAt: timestamp("decided_at"),
    // Once approved + promoted to a knowledge_entry, this records the
    // resulting entry id so we can avoid double-promotion and link
    // back from the review UI.
    promotedEntryId: uuid("promoted_entry_id").references(
      () => knowledgeEntries.id,
      { onDelete: "set null" },
    ),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    // BL-TENANT-AUDIT 2026-09 — leading org index (drizzle/0077).
    organizationIdIdx: index("knowledge_extraction_candidate_organization_id_idx").on(t.organizationId, t.artifactId),
  }),
);

export type KnowledgeExtractionRun =
  typeof knowledgeExtractionRuns.$inferSelect;
export type NewKnowledgeExtractionRun =
  typeof knowledgeExtractionRuns.$inferInsert;
export type KnowledgeExtractionRunStatus =
  (typeof knowledgeExtractionRunStatusEnum.enumValues)[number];
export type KnowledgeExtractionCandidate =
  typeof knowledgeExtractionCandidates.$inferSelect;
export type NewKnowledgeExtractionCandidate =
  typeof knowledgeExtractionCandidates.$inferInsert;
export type KnowledgeExtractionDecision =
  (typeof knowledgeExtractionDecisionEnum.enumValues)[number];

/**
 * Phase 10d — semantic search across the corpus.
 *
 * Each artifact's raw_text is split into ~2k-char chunks with overlap
 * and each chunk gets a 1536-dim embedding (OpenAI text-embedding-3-
 * small in live mode; deterministic stub vectors in stub mode so the
 * UI is testable without an API key).
 *
 * Cosine similarity queries run via raw SQL using pgvector's `<=>`
 * operator. The migration enables the extension and creates an
 * IVFFlat index. Drizzle treats the `embedding` column as text on
 * the JS side and we serialize/deserialize the array ourselves.
 */
export const KNOWLEDGE_EMBEDDING_DIM = 1536;

export const knowledgeArtifactChunks = pgTable("knowledge_artifact_chunk", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  artifactId: uuid("artifact_id")
    .notNull()
    .references(() => knowledgeArtifacts.id, { onDelete: "cascade" }),
  chunkIndex: integer("chunk_index").notNull(),
  content: text("content").notNull(),
  // `vector(1536)` in SQL (drizzle/0022), text on the JS side — see
  // `vector1536`. Reads parse JSON; writes serialize via
  // `[1.0,2.0,...]::vector` casts in raw SQL.
  embedding: vector1536("embedding"),
  tokenCount: integer("token_count").notNull().default(0),
  charStart: integer("char_start").notNull().default(0),
  charEnd: integer("char_end").notNull().default(0),
  embeddingProvider: text("embedding_provider").notNull().default(""),
  embeddingModel: text("embedding_model").notNull().default(""),
  embeddedAt: timestamp("embedded_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => ({
  // drizzle/0022 (BL-TENANT-DRIFT mirror).
  artifactIdx: index("knowledge_artifact_chunk_artifact_id_idx").on(t.artifactId),
  organizationIdIdx: index("knowledge_artifact_chunk_organization_id_idx").on(t.organizationId),
  // Cosine index for semantic search — IVFFlat in drizzle/0022, dropped and
  // rebuilt as HNSW in drizzle/0082 (BL-AIP-4). Org-blind by nature, which
  // is why every `<=>` query must filter organization_id (check-isolation D).
  embeddingHnswIdx: index("knowledge_artifact_chunk_embedding_hnsw_idx")
    .using("hnsw", t.embedding.op("vector_cosine_ops"))
    .with({ m: 16, ef_construction: 64 }),
  // BL-AIP-4b (drizzle/0084) — full-text half of hybrid Brain search.
  contentTsvIdx: index("knowledge_artifact_chunk_content_tsv_idx").using(
    "gin",
    sql`to_tsvector('english', ${t.content})`,
  ),
}));

export type KnowledgeArtifactChunk =
  typeof knowledgeArtifactChunks.$inferSelect;
export type NewKnowledgeArtifactChunk =
  typeof knowledgeArtifactChunks.$inferInsert;

// ────────────────────────────────────────────────────────────────────
// Rate limiting (audit PR-5)
// ────────────────────────────────────────────────────────────────────

export const rateLimitCounters = pgTable(
  "rate_limit_counter",
  {
    key: text("key").notNull(),
    windowStart: timestamp("window_start").notNull(),
    count: integer("count").notNull().default(0),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.key, t.windowStart] }),
    updatedAtIdx: index("rate_limit_counter_updated_at_idx").on(t.updatedAt),
  }),
);

export type RateLimitCounter = typeof rateLimitCounters.$inferSelect;

// ────────────────────────────────────────────────────────────────────
// Customer-suggested opportunity sources (BL-6)
// ────────────────────────────────────────────────────────────────────

export const opportunitySourceRequestStatusEnum = pgEnum(
  "opportunity_source_request_status",
  ["pending", "under_review", "shipped", "rejected"],
);

export type OpportunitySourceRequestStatus =
  (typeof opportunitySourceRequestStatusEnum.enumValues)[number];

export const opportunitySourceRequests = pgTable(
  "opportunity_source_request",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    requesterUserId: text("requester_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    sourceName: text("source_name").notNull().default(""),
    description: text("description").notNull().default(""),
    /** Optional sample paste so the platform team can prototype against a real example. */
    sampleText: text("sample_text").notNull().default(""),
    status: opportunitySourceRequestStatusEnum("status")
      .notNull()
      .default("pending"),
    /** Platform-side triage notes. Super-admin only writes to this. */
    platformNotes: text("platform_notes").notNull().default(""),
    /** Set whenever status changes; powers "moved to under_review 3d ago". */
    statusChangedAt: timestamp("status_changed_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    orgCreatedIdx: index("opportunity_source_request_org_created_idx").on(
      t.organizationId,
      t.createdAt,
    ),
    statusCreatedIdx: index(
      "opportunity_source_request_status_created_idx",
    ).on(t.status, t.createdAt),
  }),
);

export type OpportunitySourceRequest =
  typeof opportunitySourceRequests.$inferSelect;
export type NewOpportunitySourceRequest =
  typeof opportunitySourceRequests.$inferInsert;

// ────────────────────────────────────────────────────────────────────
// AI document review + Capability Matrix + Question Generator (BL-23)
// ────────────────────────────────────────────────────────────────────

export const solicitationReviewStatusEnum = pgEnum(
  "solicitation_review_status",
  ["pending", "running", "complete", "failed"],
);

export type SolicitationReviewStatus =
  (typeof solicitationReviewStatusEnum.enumValues)[number];

/**
 * Structured AI output stored on solicitation_review.result.
 * Mirrors the shape returned by the review prompt; consumed by both
 * the matrix and the question-set actions.
 */
export type SolicitationReviewResult = {
  /** 1-2 paragraph plain-prose synopsis. */
  summary: string;
  /** Section L (instructions) bullet points. */
  sectionL: string[];
  /** Section M (evaluation factors) bullet points with weights when stated. */
  sectionM: string[];
  /** Discrete requirements with kind + citation. */
  requirements: {
    id: string;
    kind: "shall" | "should" | "may";
    text: string;
    sectionRef: string;
    capabilityArea: string;
  }[];
  /** Capability buckets the model surfaces — used as the rows of the matrix. */
  capabilityAreas: string[];
  evaluationFactors: { name: string; weight: string; notes: string }[];
  periodOfPerformance: string;
  placeOfPerformance: string;
  setAside: string;
  /** Mandatory certifications / clearance requirements. */
  mandatoryCertifications: string[];
  /** Questions the model itself flagged during the review (separate from the question generator output). */
  flaggedQuestions: string[];
  /**
   * BL-STAB-9 — set when the requirements, Sections L/M and evaluation
   * factors were taken from the parse (`review-basis.ts`) rather than
   * re-extracted by the review. `hash` tells a stale review apart.
   * Absent on reviews made before.
   */
  basis?: { source: "parse"; hash: string; requirementCount: number };
};

export const solicitationReviews = pgTable(
  "solicitation_review",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    solicitationId: uuid("solicitation_id")
      .notNull()
      .references(() => solicitations.id, { onDelete: "cascade" }),
    status: solicitationReviewStatusEnum("status")
      .notNull()
      .default("pending"),
    result: jsonb("result")
      .$type<SolicitationReviewResult>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    error: text("error").notNull().default(""),
    model: text("model").notNull().default(""),
    stubbed: boolean("stubbed").notNull().default(false),
    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    completedAt: timestamp("completed_at"),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    orgSolicitationUq: uniqueIndex(
      "solicitation_review_org_solicitation_uq",
    ).on(t.organizationId, t.solicitationId),
    statusIdx: index("solicitation_review_status_idx").on(
      t.organizationId,
      t.status,
    ),
  }),
);

export type SolicitationReview = typeof solicitationReviews.$inferSelect;
export type NewSolicitationReview = typeof solicitationReviews.$inferInsert;

/** One cell in the capability matrix. */
export type CapabilityMatrixCell = {
  requirementId: string;
  /** "knowledge:<entryId>" or "" if no supporting evidence found. */
  capabilityRef: string;
  status: "strong" | "partial" | "gap" | "not_addressed";
  /** Verbatim slice from the supporting knowledge entry, if any. */
  citation: string;
  /** 1-2 sentence narrative explaining the fit (or the gap). */
  narrative: string;
};

export const solicitationCapabilityMatrices = pgTable(
  "solicitation_capability_matrix",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    solicitationId: uuid("solicitation_id")
      .notNull()
      .references(() => solicitations.id, { onDelete: "cascade" }),
    solicitationReviewId: uuid("solicitation_review_id")
      .notNull()
      .references(() => solicitationReviews.id, { onDelete: "cascade" }),
    cells: jsonb("cells")
      .$type<CapabilityMatrixCell[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    pwinRecommendationLow: integer("pwin_recommendation_low")
      .notNull()
      .default(0),
    pwinRecommendationHigh: integer("pwin_recommendation_high")
      .notNull()
      .default(0),
    model: text("model").notNull().default(""),
    stubbed: boolean("stubbed").notNull().default(false),
    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    orgSolicitationUq: uniqueIndex(
      "solicitation_capability_matrix_org_solicitation_uq",
    ).on(t.organizationId, t.solicitationId),
  }),
);

export type SolicitationCapabilityMatrix =
  typeof solicitationCapabilityMatrices.$inferSelect;
export type NewSolicitationCapabilityMatrix =
  typeof solicitationCapabilityMatrices.$inferInsert;

/** One question in a generated question set. */
export type SolicitationQuestion = {
  id: string;
  category:
    | "scope_ambiguity"
    | "evaluation_criteria"
    | "submission_logistics"
    | "technical_constraints"
    | "security_clearance"
    | "subcontracting";
  text: string;
  rationale: string;
  /** e.g. "L.5.2.1", "M-3", "C.3" — references back into the source doc. */
  sectionRef: string;
};

export const solicitationQuestionSets = pgTable(
  "solicitation_question_set",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    solicitationId: uuid("solicitation_id")
      .notNull()
      .references(() => solicitations.id, { onDelete: "cascade" }),
    solicitationReviewId: uuid("solicitation_review_id")
      .notNull()
      .references(() => solicitationReviews.id, { onDelete: "cascade" }),
    questions: jsonb("questions")
      .$type<SolicitationQuestion[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    model: text("model").notNull().default(""),
    stubbed: boolean("stubbed").notNull().default(false),
    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    orgSolicitationUq: uniqueIndex(
      "solicitation_question_set_org_solicitation_uq",
    ).on(t.organizationId, t.solicitationId),
  }),
);

export type SolicitationQuestionSet =
  typeof solicitationQuestionSets.$inferSelect;
export type NewSolicitationQuestionSet =
  typeof solicitationQuestionSets.$inferInsert;

// ────────────────────────────────────────────────────────────────────
// Tenant-scoped audit log (BL-12)
// ────────────────────────────────────────────────────────────────────

// ────────────────────────────────────────────────────────────────────
// BD INTELLIGENCE SUITE (BL-25)
//
// Reference data + per-tenant capture artefacts that hang off the
// /intelligence routes. The 8(a) registry is global because it
// describes external firms (not user data); watchlists and saved
// searches are tenant-scoped.
// ────────────────────────────────────────────────────────────────────

/**
 * Socioeconomic cert codes supported by the registry. SAM.gov's
 * `sbaBusinessTypeCode` values are mapped to these short keys for
 * filtering/display. Add new codes here when expanding coverage.
 */
export const CERT_TYPES = [
  "8a",
  "hubzone",
  "wosb",
  "edwosb",
  "sdvosb",
  "vob",
  "native_american",
] as const;
export type CertType = (typeof CERT_TYPES)[number];

export const certFirms = pgTable(
  "cert_firm",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /**
     * SAM UEI. NOT globally unique — a single firm can hold multiple
     * certs (8(a) + HUBZone + WOSB, for example). Uniqueness is
     * enforced on (uei, cert_type) via `ueiCertTypeIdx`.
     */
    uei: text("uei").notNull(),
    /** '8a' | 'hubzone' | 'wosb' | 'edwosb' | 'sdvosb' | 'vob' | 'native_american' */
    certType: text("cert_type").notNull().default("8a"),
    firmName: text("firm_name").notNull(),
    firmNameNorm: text("firm_name_norm").notNull().default(""),
    certEntryDate: timestamp("cert_entry_date", { mode: "date" }),
    certExitDate: timestamp("cert_exit_date", { mode: "date" }),
    status: text("status").notNull().default("unknown"),
    naicsPrimary: text("naics_primary").notNull().default(""),
    city: text("city").notNull().default(""),
    state: text("state").notNull().default(""),
    source: text("source").notNull().default(""),
    sourceUpdatedAt: timestamp("source_updated_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    ueiCertTypeIdx: uniqueIndex("cert_firm_uei_cert_type_idx").on(
      t.uei,
      t.certType,
    ),
    nameNormIdx: index("cert_firm_name_norm_idx").on(t.firmNameNorm),
    exitDateIdx: index("cert_firm_exit_date_idx").on(t.certExitDate),
  }),
);

export type CertFirm = typeof certFirms.$inferSelect;

export const certImportRuns = pgTable(
  "cert_import_run",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    startedAt: timestamp("started_at").notNull().defaultNow(),
    finishedAt: timestamp("finished_at"),
    status: text("status").notNull().default("running"),
    /** Which cert type the pull targeted ('8a', 'hubzone', ...). */
    certType: text("cert_type").notNull().default("8a"),
    source: text("source").notNull().default(""),
    rowsSeen: integer("rows_seen").notNull().default(0),
    rowsUpserted: integer("rows_upserted").notNull().default(0),
    error: text("error").notNull().default(""),
  },
  (t) => ({
    startedIdx: index("cert_import_run_started_idx").on(t.startedAt),
  }),
);

export type CertImportRun = typeof certImportRuns.$inferSelect;

/**
 * BL-STAB-10b — FORGE's copy of SAM.gov's public notice descriptions, from
 * the nightly Contract Opportunities file (drizzle/0129). Platform data:
 * no organization, no user. `state`: text | truncated (cut at 32,000
 * characters) | none | link (a URL, treated as missing). `gone_on`: the
 * first complete file the notice was missing from (purged 30 days later).
 */
export const samNotices = pgTable(
  "sam_notice",
  {
    noticeId: varchar("notice_id", { length: 32 }).primaryKey(),
    description: text("description"),
    state: varchar("state", { length: 10 }).notNull(),
    postedAt: timestamp("posted_at"),
    digest: varchar("digest", { length: 32 }).notNull(),
    goneOn: date("gone_on"),
  },
  (t) => ({
    goneIdx: index("sam_notice_gone_idx").on(t.goneOn).where(sql`"gone_on" IS NOT NULL`),
  }),
);

export const samNoticeLoadRuns = pgTable(
  "sam_notice_load_run",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    status: varchar("status", { length: 12 }).notNull().default("running"),
    etag: text("etag").notNull().default(""),
    sourceModifiedAt: timestamp("source_modified_at", { withTimezone: true }),
    bytes: bigint("bytes", { mode: "number" }).notNull().default(0),
    rowsSeen: integer("rows_seen").notNull().default(0),
    rowsWritten: integer("rows_written").notNull().default(0),
    rowsGone: integer("rows_gone").notNull().default(0),
    rowsPurged: integer("rows_purged").notNull().default(0),
    rowsSkipped: integer("rows_skipped").notNull().default(0),
    newestPostedAt: timestamp("newest_posted_at"),
    error: text("error").notNull().default(""),
  },
  (t) => ({
    startedIdx: index("sam_notice_load_run_started_idx").on(t.startedAt),
  }),
);

/**
 * Singleton key/value store for platform-wide (non-tenant) settings.
 * First user is the cert-retention threshold for the monthly refresh
 * cron. Pattern is intentional: don't spin a fresh table for each
 * little knob.
 */
export const platformSettings = pgTable("platform_setting", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  updatedBy: text("updated_by").references(() => users.id, {
    onDelete: "set null",
  }),
});

export type PlatformSetting = typeof platformSettings.$inferSelect;

export const bdWatchlistItems = pgTable(
  "bd_watchlist_item",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    createdBy: text("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    /** 'award' | 'firm' */
    kind: text("kind").notNull(),
    /** USAspending generated_internal_id for awards; UEI for firms. */
    externalId: text("external_id").notNull(),
    label: text("label").notNull().default(""),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    orgKindExtIdx: uniqueIndex("bd_watchlist_item_org_kind_ext_idx").on(
      t.organizationId,
      t.kind,
      t.externalId,
    ),
    orgKindCreatedIdx: index("bd_watchlist_item_org_kind_created_idx").on(
      t.organizationId,
      t.kind,
      t.createdAt,
    ),
  }),
);

export type BdWatchlistItem = typeof bdWatchlistItems.$inferSelect;

export const bdSavedSearches = pgTable(
  "bd_saved_search",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    createdBy: text("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    /** 'awards' | 'firms' */
    kind: text("kind").notNull(),
    criteria: jsonb("criteria")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    shared: boolean("shared").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    lastRunAt: timestamp("last_run_at"),
  },
  (t) => ({
    orgOwnerIdx: index("bd_saved_search_org_owner_idx").on(
      t.organizationId,
      t.createdBy,
      t.createdAt,
    ),
    orgSharedIdx: index("bd_saved_search_org_shared_idx").on(
      t.organizationId,
      t.shared,
      t.createdAt,
    ),
  }),
);

export type BdSavedSearch = typeof bdSavedSearches.$inferSelect;

export const auditLogs = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    actorUserId: text("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    /**
     * Email snapshot at time of action — survives later deletion of
     * the actor, so the log stays readable even after offboarding.
     */
    actorEmailSnapshot: text("actor_email_snapshot").notNull().default(""),
    /**
     * Free-form action verb. Convention: "<resource>.<verb>", e.g.
     *   opportunity.create, proposal.advance_stage, settings.update,
     *   user.invite, solicitation.upload, knowledge_entry.delete
     */
    action: text("action").notNull(),
    resourceType: text("resource_type").notNull().default(""),
    resourceId: text("resource_id").notNull().default(""),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    ip: text("ip").notNull().default(""),
    userAgent: text("user_agent").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    orgCreatedIdx: index("audit_log_org_created_idx").on(
      t.organizationId,
      t.createdAt,
    ),
    orgResourceIdx: index("audit_log_org_resource_idx").on(
      t.organizationId,
      t.resourceType,
      t.resourceId,
    ),
    orgActorIdx: index("audit_log_org_actor_idx").on(
      t.organizationId,
      t.actorUserId,
      t.createdAt,
    ),
  }),
);

export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;

/**
 * BL-TENANT-AUDIT part 2c-2 (C-14, C-15; migration 0207) — what ForgeAXI
 * staff (super admins) do and look at, platform-wide. Not a tenant table:
 * no `organization_id`, and `target_organization_id` (the company the
 * action was about, when there is one) has no foreign key, so deleting a
 * company keeps the record. Written by `recordStaffAudit` /
 * `recordStaffRead` (`src/lib/staff-audit.ts`).
 */
export const staffAuditLogs = pgTable(
  "staff_audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorUserId: text("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    actorEmailSnapshot: text("actor_email_snapshot").notNull().default(""),
    action: text("action").notNull(),
    resourceType: text("resource_type").notNull().default(""),
    resourceId: text("resource_id").notNull().default(""),
    targetOrganizationId: uuid("target_organization_id"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    ip: text("ip").notNull().default(""),
    userAgent: text("user_agent").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    createdIdx: index("staff_audit_log_created_idx").on(t.createdAt),
    targetIdx: index("staff_audit_log_target_idx").on(
      t.targetOrganizationId,
      t.createdAt,
    ),
  }),
);

// ─────────────────────────────────────────────────────────────────────
// BL-16 — subscription tiers + tenant subscriptions
// ─────────────────────────────────────────────────────────────────────

export const tenantSubscriptionStatusEnum = pgEnum(
  "tenant_subscription_status",
  ["trial", "active", "past_due", "canceled", "paused"],
);
export type TenantSubscriptionStatus =
  (typeof tenantSubscriptionStatusEnum.enumValues)[number];

/**
 * Feature flags carried by a `subscription_tier.feature_flags` JSONB.
 * New flags are added here AND in a follow-up migration that bumps
 * existing rows' defaults. The runtime gate (BL-16 Phase B) reads
 * the merged shape: tier.feature_flags ⨯ tenant.custom_overrides.
 */
export type TierFeatureFlags = {
  aiAutoDraft: boolean;
  winnerAnalysis: boolean;
  complianceMatrix: boolean;
  bulkExport: boolean;
  apiAccess: boolean;
  customTemplates: boolean;
  /** Slice 2c — the Reports page (drizzle/0109 sets it on existing tiers). */
  advancedReporting: boolean;
};

/**
 * Quotas carried by a `subscription_tier.quotas` JSONB. A value of `0`
 * means "unlimited" (Platinum semantics) so the type avoids needing a
 * sentinel value for unlimited.
 */
export type TierQuotas = {
  /**
   * BL-16 Phase B-3a — per-month AI request count. A poor cost proxy
   * on its own (one call can be cheap or expensive); keep but pair with
   * `aiTokensPerMonth` below for actual margin protection. 0 = unlimited.
   */
  aiRequestsPerMonth: number;
  /**
   * BL-PACKAGES Slice 1 — per-month AI token cap (input + output
   * tokens combined). Enforced at the AI gateway in
   * `completeForTenant`. 0 = unlimited (Platinum / Enterprise semantics).
   */
  aiTokensPerMonth: number;
  /**
   * BL-NAV-LIFECYCLE 5b — web searches included per month for proposal
   * research (counted in tenant_usage_counter). Unlike every quota above,
   * a missing key or 0 means NONE included, never unlimited: a search
   * costs real money.
   */
  webSearchesPerMonth?: number;
  /**
   * BL-ACCESS-REQUEST phase 3a (drizzle/0202) — partner users included
   * (active Partner memberships plus their open invitations). Like web
   * searches, a missing key or 0 means NONE, never unlimited. Partner
   * users do not count toward `seatsIncluded`.
   */
  partnerUsersIncluded?: number;
  /**
   * BL-SCOUT-PORTAL-LOGIN phase 1 (drizzle/0217) — procurement portals a
   * company may add under Settings → Portals. A missing key or 0 means
   * NONE, never unlimited; the `portals` add-on adds more.
   */
  portalsIncluded?: number;
  seatsIncluded: number;
  storageGb: number;
  proposalsPerMonth: number;
};

export const subscriptionTiers = pgTable(
  "subscription_tier",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: varchar("slug", { length: 32 }).notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    priceMonthlyCents: integer("price_monthly_cents").notNull().default(0),
    priceYearlyCents: integer("price_yearly_cents").notNull().default(0),
    /**
     * BL-17 Slice 3 — Stripe Price ids for self-serve checkout.
     * Super-admin pastes these from the Stripe Dashboard after creating
     * the Product + Prices. Null = "not buyable via self-serve"
     * (Enterprise tier with sales-assisted invoicing only).
     */
    stripePriceIdMonthly: text("stripe_price_id_monthly"),
    stripePriceIdYearly: text("stripe_price_id_yearly"),
    featureFlags: jsonb("feature_flags")
      .$type<TierFeatureFlags>()
      .notNull()
      .default(
        sql`'{}'::jsonb` as unknown as TierFeatureFlags,
      ),
    quotas: jsonb("quotas")
      .$type<TierQuotas>()
      .notNull()
      .default(sql`'{}'::jsonb` as unknown as TierQuotas),
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    sortIdx: index("subscription_tier_sort_idx").on(t.sortOrder),
  }),
);

export type SubscriptionTier = typeof subscriptionTiers.$inferSelect;
export type NewSubscriptionTier = typeof subscriptionTiers.$inferInsert;

export const tenantSubscriptions = pgTable(
  "tenant_subscription",
  {
    organizationId: uuid("organization_id")
      .primaryKey()
      .references(() => organizations.id, { onDelete: "cascade" }),
    tierId: uuid("tier_id")
      .notNull()
      .references(() => subscriptionTiers.id, { onDelete: "restrict" }),
    status: tenantSubscriptionStatusEnum("status").notNull().default("active"),
    currentPeriodStart: timestamp("current_period_start"),
    currentPeriodEnd: timestamp("current_period_end"),
    trialUntil: timestamp("trial_until"),
    cancelAt: timestamp("cancel_at"),
    /**
     * BL-17 Slice 2 — Stripe binding. Null until a tenant goes through
     * Stripe Checkout; populated by the `checkout.session.completed`
     * webhook. Look-up indexes are created in the migration; queries
     * filter `WHERE stripe_customer_id IS NOT NULL` to use them.
     */
    stripeCustomerId: text("stripe_customer_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    /**
     * Per-tenant overrides on top of the tier defaults. Shape mirrors
     * the merged TierFeatureFlags + TierQuotas. Examples:
     *   { "quotas": { "aiRequestsPerMonth": 5000 } }
     *   { "featureFlags": { "winnerAnalysis": true } }
     *   { "aiModels": { "section_draft": "claude-opus-5", "fast": "claude-haiku-4-5-20251001" } }
     * The runtime gate reads tier.X then applies overrides.X on top.
     * `aiModels` (BL-AI-ROUTING) is keyed by AI feature or model class
     * and read by the AI gateway; see src/lib/ai-routing.ts.
     * `aiBudget` (BL-AIP-7c) is the tenant admin's own monthly ceiling;
     * it can only lower the effective quota, never raise it.
     */
    customOverrides: jsonb("custom_overrides")
      .$type<{
        featureFlags?: Partial<TierFeatureFlags>;
        quotas?: Partial<TierQuotas>;
        aiModels?: Record<string, string>;
        aiBudget?: { tokensPerMonth?: number; requestsPerMonth?: number };
        /** BL-NAV-LIFECYCLE 5b — the tenant's research switch, domain lists and own monthly search cap (src/lib/research-logic.ts). */
        research?: {
          enabled?: boolean;
          allowedDomains?: string[];
          blockedDomains?: string[];
          monthlyCap?: number;
        };
      }>()
      .notNull()
      .default({}),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    tierIdx: index("tenant_subscription_tier_idx").on(t.tierId),
    statusIdx: index("tenant_subscription_status_idx").on(t.status),
    // Partial indexes — only Stripe-bound rows, as created in drizzle/0056
    // (BL-TENANT-DRIFT mirror). Webhook handlers hit these to resolve the
    // tenant from a customer/subscription id payload.
    stripeCustomerIdx: index("tenant_subscription_stripe_customer_idx")
      .on(t.stripeCustomerId)
      .where(sql`${t.stripeCustomerId} IS NOT NULL`),
    stripeSubscriptionIdx: index("tenant_subscription_stripe_subscription_idx")
      .on(t.stripeSubscriptionId)
      .where(sql`${t.stripeSubscriptionId} IS NOT NULL`),
  }),
);

export type TenantSubscription = typeof tenantSubscriptions.$inferSelect;
export type NewTenantSubscription = typeof tenantSubscriptions.$inferInsert;

/**
 * BL-PACKAGES add-ons Slice 1 — the à la carte catalogue (drizzle/0105).
 *
 * Platform-wide, not tenant-scoped: what a tenant can buy or be granted
 * on top of its tier. `kind` is `ai_tokens` (extra `ai_tokens_per_month`
 * per unit) or `feature` (turns one `TierFeatureFlags` key on).
 * `stripe_price_id` is the recurring monthly Stripe Price when the
 * add-on is sold by card; null = granted by a platform admin only.
 */
export const tierAddons = pgTable("tier_addon", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: varchar("slug", { length: 32 }).notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  kind: text("kind").$type<"ai_tokens" | "feature" | "seats" | "storage" | "portals">().notNull().default("ai_tokens"),
  aiTokensPerMonth: integer("ai_tokens_per_month").notNull().default(0),
  // Slice 2b (drizzle/0108) — seats or GB each unit adds, for the seats
  // and storage kinds.
  amountPerUnit: integer("amount_per_unit").notNull().default(0),
  featureFlag: text("feature_flag").$type<keyof TierFeatureFlags>(),
  priceMonthlyCents: integer("price_monthly_cents").notNull().default(0),
  stripePriceId: text("stripe_price_id"),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type TierAddon = typeof tierAddons.$inferSelect;

/**
 * BL-PACKAGES add-ons Slice 1 — a tenant's grant of one catalogue entry
 * (drizzle/0105). `source` is `manual` (platform admin on
 * /admin/orgs/[id]) or `stripe` (checkout; the webhook keeps `status`
 * in step with the Stripe subscription). The subscription gate adds
 * every live grant (active, started, not ended, catalogue entry active)
 * on top of the tier and overrides.
 */
export const tenantAddons = pgTable(
  "tenant_addon",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    addonId: uuid("addon_id")
      .notNull()
      .references(() => tierAddons.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull().default(1),
    status: text("status").$type<"active" | "canceled">().notNull().default("active"),
    source: text("source").$type<"manual" | "stripe">().notNull().default("manual"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    stripeSubscriptionItemId: text("stripe_subscription_item_id"),
    grantedByUserId: text("granted_by_user_id").references(() => users.id, { onDelete: "set null" }),
    note: text("note").notNull().default(""),
    startsAt: timestamp("starts_at").notNull().defaultNow(),
    endsAt: timestamp("ends_at"),
    canceledAt: timestamp("canceled_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    orgStatusIdx: index("tenant_addon_org_status_idx").on(t.organizationId, t.status),
  }),
);

export type TenantAddon = typeof tenantAddons.$inferSelect;

/**
 * BL-AUTH-ABUSE Slice 2b — the Request-a-trial queue (drizzle/0106).
 * Platform-level: a request becomes a tenant only when a platform admin
 * approves it, and `createdOrganizationId` then points at the trial
 * workspace. One pending request per email (partial unique index).
 */
export const trialRequests = pgTable(
  "trial_request",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    emailDomain: text("email_domain").notNull(),
    company: text("company").notNull(),
    jobTitle: text("job_title").notNull().default(""),
    message: text("message").notNull().default(""),
    status: text("status").$type<"pending" | "approved" | "declined">().notNull().default("pending"),
    sourceIp: text("source_ip").notNull().default(""),
    decidedAt: timestamp("decided_at"),
    decidedByUserId: text("decided_by_user_id").references(() => users.id, { onDelete: "set null" }),
    declineReason: text("decline_reason").notNull().default(""),
    createdOrganizationId: uuid("created_organization_id").references(() => organizations.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    statusCreatedIdx: index("trial_request_status_created_idx").on(t.status, t.createdAt),
    pendingEmailUq: uniqueIndex("trial_request_pending_email_uq")
      .on(t.email)
      .where(sql`${t.status} = 'pending'`),
  }),
);

export type TrialRequest = typeof trialRequests.$inferSelect;

/**
 * BL-ACCESS-REQUEST phase 2a — a company person asks to join
 * (docs/design/BL-ACCESS-REQUEST.md §4). `organization_id` is set only
 * once the confirmed address routes to exactly one environment; before
 * that, and for requests that route nowhere, it is null.
 */
export type AccessRequestStatus =
  | "unconfirmed" // asked, address not yet confirmed
  | "open" // routed to one environment; waits for its admins
  | "unrouted" // no environment owns the domain (or a public mailbox)
  | "held" // more than one environment owns the domain: platform admins
  | "already_member" // the person already has access there
  | "duplicate" // an open request to the same environment exists
  | "refused_recent" // rejected there within 30 days: closed automatically
  | "approved"
  | "rejected"
  | "expired"
  | "link"; // phase 4: a partner user's colleague link, not used yet

/**
 * How a request came: the public form, the signed-in account menu (§4.2),
 * or a partner user's colleague link (phase 4, §7.4).
 */
export type AccessRequestVia = "form" | "signed_in" | "partner_link";

export const accessRequests = pgTable(
  "access_request",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    emailDomain: text("email_domain").notNull(),
    name: text("name").notNull(),
    jobTitle: text("job_title").notNull().default(""),
    note: text("note").notNull().default(""),
    status: text("status").$type<AccessRequestStatus>().notNull().default("unconfirmed"),
    via: text("via").$type<AccessRequestVia>().notNull().default("form"),
    organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
    sourceIp: text("source_ip").notNull().default(""),
    confirmedAt: timestamp("confirmed_at"),
    routedAt: timestamp("routed_at"),
    remindedAt: timestamp("reminded_at"),
    decidedAt: timestamp("decided_at"),
    decidedByUserId: text("decided_by_user_id").references(() => users.id, { onDelete: "set null" }),
    decisionReason: text("decision_reason").notNull().default(""),
    // Phase 4 (drizzle/0205): a partner colleague's request link. The
    // request is routed by the link (this opportunity, this partner
    // company), not by the address's domain.
    opportunityId: uuid("opportunity_id").references(() => opportunities.id, { onDelete: "cascade" }),
    partnerId: uuid("partner_id").references(() => opportunityPartners.id, { onDelete: "set null" }),
    linkByUserId: text("link_by_user_id").references(() => users.id, { onDelete: "set null" }),
    linkTokenHash: text("link_token_hash"),
    linkExpiresAt: timestamp("link_expires_at"),
    linkUsedAt: timestamp("link_used_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    linkTokenUq: uniqueIndex("access_request_link_token_uq").on(t.linkTokenHash).where(sql`${t.linkTokenHash} IS NOT NULL`),
    linkByIdx: index("access_request_link_by_idx").on(t.organizationId, t.opportunityId, t.linkByUserId, t.status),
    orgStatusIdx: index("access_request_org_status_idx").on(t.organizationId, t.status, t.createdAt),
    emailCreatedIdx: index("access_request_email_created_idx").on(t.email, t.createdAt),
    statusCreatedIdx: index("access_request_status_created_idx").on(t.status, t.createdAt),
    openUq: uniqueIndex("access_request_open_uq")
      .on(t.organizationId, t.email)
      .where(sql`${t.status} = 'open'`),
  }),
);

export type AccessRequest = typeof accessRequests.$inferSelect;

/**
 * BL-FILE-ACCESS part 1 (drizzle/0212) — a proposal writer's tick on
 * "Shared with partners" waits here for a team lead of the opportunity
 * (docs/design/BL-FILE-ACCESS.md §4). `file_kind` + `file_id` name the
 * file: a `solicitation` or a `solicitation_document`. One open request
 * per file.
 */
export type FileShareRequestStatus = "open" | "approved" | "rejected" | "withdrawn";

export const fileShareRequests = pgTable(
  "file_share_request",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    fileKind: text("file_kind").$type<"solicitation" | "document">().notNull(),
    fileId: uuid("file_id").notNull(),
    requestedByUserId: text("requested_by_user_id").references(() => users.id, { onDelete: "set null" }),
    note: text("note").notNull().default(""),
    status: text("status").$type<FileShareRequestStatus>().notNull().default("open"),
    decidedByUserId: text("decided_by_user_id").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at"),
    decisionReason: text("decision_reason").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    orgOppIdx: index("file_share_request_org_opp_idx").on(t.organizationId, t.opportunityId, t.status),
    openUq: uniqueIndex("file_share_request_open_uq")
      .on(t.organizationId, t.fileKind, t.fileId)
      .where(sql`${t.status} = 'open'`),
  }),
);

/**
 * BL-FILE-ACCESS part 2a (drizzle/0213) — the people named on a
 * protected file, besides admins, the pricing role and the
 * opportunity's leads (docs/design/BL-FILE-ACCESS.md §5.2). `file_kind`
 * is `document` (a `solicitation_document`) in this version.
 */
export const fileAccessGrants = pgTable(
  "file_access_grant",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    fileKind: text("file_kind").$type<"document">().notNull(),
    fileId: uuid("file_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    grantedByUserId: text("granted_by_user_id").references(() => users.id, { onDelete: "set null" }),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.fileKind, t.fileId, t.userId] }),
    orgFileIdx: index("file_access_grant_org_file_idx").on(t.organizationId, t.fileKind, t.fileId),
  }),
);

/**
 * BL-16 apiAccess — a workspace's API tokens for the read-only /api/v1
 * API (drizzle/0107). Only the SHA-256 of the token is stored; the
 * prefix is kept for display and the audit trail. Revoked, not deleted.
 */
export const apiTokens = pgTable(
  "api_token",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tokenPrefix: varchar("token_prefix", { length: 16 }).notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    expiresAt: timestamp("expires_at"),
    lastUsedAt: timestamp("last_used_at"),
    revokedAt: timestamp("revoked_at"),
    revokedByUserId: text("revoked_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    orgCreatedIdx: index("api_token_org_created_idx").on(t.organizationId, t.createdAt),
  }),
);

export type ApiToken = typeof apiTokens.$inferSelect;

/**
 * BL-17 Slice 2 — Stripe webhook event ledger.
 *
 * One row per Stripe event we receive. Three jobs:
 *   1. Idempotency — UNIQUE on `stripe_event_id` makes retried
 *      deliveries cheap to detect (INSERT ... ON CONFLICT DO NOTHING).
 *   2. Audit trail — preserve the raw payload so billing disputes
 *      6 months later don't require Stripe-dashboard archeology.
 *   3. Reconciliation — failed handlers leave `handler_status='failed'`
 *      + payload intact for replay (Slice 4 admin UI).
 *
 * Platform-wide (no organization_id directly — `organization_id` is
 * NULLABLE because the tenant isn't known until the handler resolves
 * the stripe_customer_id). Read access is superadmin-only via the
 * platform-admin UI; never exposed to tenant users. Same posture as
 * `production_error_log` — documented in
 * `docs/audits/06-multi-tenant-firewall-2026-06.md`.
 */
export const paymentEvents = pgTable(
  "payment_event",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    stripeEventId: text("stripe_event_id").notNull().unique(),
    eventType: text("event_type").notNull(),
    stripeCustomerId: text("stripe_customer_id"),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "set null",
    }),
    payload: jsonb("payload").notNull().default({}),
    handlerStatus: text("handler_status").notNull().default("unhandled"),
    handlerError: text("handler_error").notNull().default(""),
    receivedAt: timestamp("received_at").notNull().defaultNow(),
    processedAt: timestamp("processed_at"),
  },
  (t) => ({
    receivedIdx: index("payment_event_received_idx").on(t.receivedAt),
    // Partial indexes, as created in drizzle/0056 (BL-TENANT-DRIFT mirror).
    orgReceivedIdx: index("payment_event_org_received_idx")
      .on(t.organizationId, t.receivedAt)
      .where(sql`${t.organizationId} IS NOT NULL`),
    handlerStatusIdx: index("payment_event_handler_status_idx")
      .on(t.handlerStatus, t.receivedAt)
      .where(sql`${t.handlerStatus} IN ('failed', 'unhandled')`),
  }),
);

export type PaymentEvent = typeof paymentEvents.$inferSelect;
export type NewPaymentEvent = typeof paymentEvents.$inferInsert;

/**
 * BL-16 Phase B-3a — quota counters.
 *
 * One row per (organization, quota key, monthly period). The helper
 * in `src/lib/subscription-gates.ts` performs an UPSERT on increment;
 * the composite PK (organization_id, key, period_start) ensures
 * idempotent writes. Old rows stay around as historical data.
 */
export const tenantUsageCounters = pgTable(
  "tenant_usage_counter",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    key: varchar("key", { length: 64 }).notNull(),
    periodStart: timestamp("period_start").notNull(),
    periodEnd: timestamp("period_end").notNull(),
    value: integer("value").notNull().default(0),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.organizationId, t.key, t.periodStart] }),
    periodIdx: index("tenant_usage_counter_period_idx").on(
      t.organizationId,
      t.key,
      t.periodEnd,
    ),
  }),
);

export type TenantUsageCounter = typeof tenantUsageCounters.$inferSelect;

/**
 * BL-NAV-LIFECYCLE 5b — the numbered public sources one research run
 * gathered for a proposal. The drafter offers them next to the company's
 * own records; a web claim cites its URL. Search text is untrusted:
 * stored as quoted data, never as instructions. A new run replaces the
 * proposal's earlier set. Migration 0171.
 */
export const proposalResearchSources = pgTable(
  "proposal_research_source",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    ordinal: integer("ordinal").notNull(),
    url: text("url").notNull(),
    title: text("title").notNull().default(""),
    excerpt: text("excerpt").notNull().default(""),
    pageAge: text("page_age"),
    retrievedAt: timestamp("retrieved_at").notNull().defaultNow(),
    createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => ({
    ordinalIdx: uniqueIndex("proposal_research_source_ordinal_idx").on(t.proposalId, t.ordinal),
    orgIdx: index("proposal_research_source_org_idx").on(t.organizationId, t.proposalId),
  }),
);

export type ProposalResearchSource = typeof proposalResearchSources.$inferSelect;

/**
 * BL-NAV-LIFECYCLE 5b-2 — the prepaid search packs FORGE sells. Platform-wide
 * (no tenant column). The price goes inline to Stripe Checkout. Migration 0173.
 */
export const searchPacks = pgTable(
  "search_pack",
  {
    slug: varchar("slug", { length: 64 }).primaryKey(),
    name: text("name").notNull(),
    searches: integer("searches").notNull(),
    priceCents: integer("price_cents").notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("usd"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    searchesCheck: check("search_pack_searches_check", sql`${t.searches} > 0`),
    priceCheck: check("search_pack_price_cents_check", sql`${t.priceCents} > 0`),
  }),
);

export type SearchPack = typeof searchPacks.$inferSelect;

/**
 * BL-NAV-LIFECYCLE 5b-2 — the pack searches a tenant holds: one row per
 * organization, never below zero. Drawn only after the plan's monthly
 * allowance; no expiry. Migration 0173.
 */
export const tenantSearchCredits = pgTable(
  "tenant_search_credit",
  {
    organizationId: uuid("organization_id")
      .primaryKey()
      .references(() => organizations.id, { onDelete: "cascade" }),
    balance: integer("balance").notNull().default(0),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    balanceCheck: check("tenant_search_credit_balance_check", sql`${t.balance} >= 0`),
  }),
);

export type SearchCreditKind = "purchase" | "draw" | "release" | "refund" | "adjust";

/**
 * BL-NAV-LIFECYCLE 5b-2 — the append-only ledger behind a tenant's pack
 * balance. Every change writes one entry in the same transaction, so the
 * balance equals the sum of its entries. Migration 0173.
 */
export const searchCreditEntries = pgTable(
  "search_credit_entry",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    delta: integer("delta").notNull(),
    kind: varchar("kind", { length: 16 }).$type<SearchCreditKind>().notNull(),
    balanceAfter: integer("balance_after").notNull(),
    packSlug: varchar("pack_slug", { length: 64 }),
    stripeCheckoutSessionId: text("stripe_checkout_session_id"),
    stripeEventId: text("stripe_event_id"),
    /** 5b-2b — a purchase keeps its payment intent so a refund finds it (migration 0174). */
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    proposalId: uuid("proposal_id").references(() => proposals.id, { onDelete: "set null" }),
    actorUserId: text("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("search_credit_entry_org_idx").on(t.organizationId, t.createdAt),
    sessionIdx: uniqueIndex("search_credit_entry_session_idx")
      .on(t.stripeCheckoutSessionId)
      .where(sql`${t.stripeCheckoutSessionId} IS NOT NULL`),
    paymentIntentIdx: index("search_credit_entry_payment_intent_idx")
      .on(t.stripePaymentIntentId)
      .where(sql`${t.stripePaymentIntentId} IS NOT NULL`),
  }),
);

export type SearchCreditEntry = typeof searchCreditEntries.$inferSelect;
export type NewTenantUsageCounter = typeof tenantUsageCounters.$inferInsert;

/**
 * BL-16 Phase C-4 — promotional codes.
 *
 * Global discount codes. Not tenant-scoped — a code applies at
 * redemption time. Times_used is a counter incremented per
 * redemption (real redemption flow lands with BL-17 billing).
 */
export const promotionCodes = pgTable(
  "promotion_code",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: varchar("code", { length: 64 }).notNull().unique(),
    description: text("description").notNull().default(""),
    discountPercent: integer("discount_percent").notNull().default(0),
    validFrom: timestamp("valid_from"),
    validUntil: timestamp("valid_until"),
    maxUses: integer("max_uses").notNull().default(0),
    timesUsed: integer("times_used").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    createdIdx: index("promotion_code_created_idx").on(t.createdAt),
  }),
);

export type PromotionCode = typeof promotionCodes.$inferSelect;
export type NewPromotionCode = typeof promotionCodes.$inferInsert;

// ─────────────────────────────────────────────────────────────────────
// BL-QC-errors — in-app production error log
// ─────────────────────────────────────────────────────────────────────

/**
 * Replaces what an external observability backend (e.g., Sentry) would
 * give us. Same idea — uncaught exceptions land here, grouped by a
 * fingerprint hashed from the stack trace's top frames so 1000 firings
 * of the same bug become 1 row with `occurrenceCount = 1000`.
 *
 * Organization context is captured when available but the column is
 * nullable — pre-auth errors (sign-in page crash, etc.) still get
 * logged with `organizationId = NULL`. The admin viewer at
 * `/admin/errors` is superadmin-scoped so it can see across tenants.
 */
export const productionErrors = pgTable(
  "production_error",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Null when the error happened before tenant context was resolved. */
    organizationId: uuid("organization_id").references(
      () => organizations.id,
      { onDelete: "set null" },
    ),
    /** Null for client-side and pre-auth errors. */
    userId: text("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    /**
     * SHA-256 of normalized stack trace (top 5 frames, line/column
     * numbers stripped). Drives dedup — same fingerprint → bump
     * occurrenceCount + update lastSeenAt instead of inserting a new
     * row.
     */
    fingerprint: text("fingerprint").notNull(),
    message: text("message").notNull(),
    stack: text("stack").notNull().default(""),
    /** "server" | "client" | "edge" — which runtime captured this. */
    runtime: text("runtime").notNull().default("server"),
    /** "production" | "preview" | "development" — VERCEL_ENV. */
    environment: text("environment").notNull().default(""),
    /** Path on the request that triggered the error (server-side only). */
    requestPath: text("request_path").notNull().default(""),
    requestMethod: text("request_method").notNull().default(""),
    httpStatus: integer("http_status"),
    userAgent: text("user_agent").notNull().default(""),
    /** Vercel deploy SHA when the error fired (helps correlate to git). */
    releaseSha: text("release_sha").notNull().default(""),
    firstSeenAt: timestamp("first_seen_at").notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at").notNull().defaultNow(),
    occurrenceCount: integer("occurrence_count").notNull().default(1),
    /** Set when an operator marks the issue as triaged. */
    acknowledgedAt: timestamp("acknowledged_at"),
    acknowledgedByUserId: text("acknowledged_by_user_id").references(
      () => users.id,
      { onDelete: "set null" },
    ),
    /** Set when the underlying bug has been fixed + verified. */
    resolvedAt: timestamp("resolved_at"),
    resolvedByUserId: text("resolved_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    notes: text("notes").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    fingerprintIdx: uniqueIndex("production_error_fingerprint_idx").on(
      t.fingerprint,
    ),
    lastSeenIdx: index("production_error_last_seen_idx").on(t.lastSeenAt),
    orgLastSeenIdx: index("production_error_org_last_seen_idx").on(
      t.organizationId,
      t.lastSeenAt,
    ),
    unresolvedIdx: index("production_error_unresolved_idx")
      .on(t.lastSeenAt)
      .where(sql`${t.resolvedAt} IS NULL`),
  }),
);

export type ProductionError = typeof productionErrors.$inferSelect;
export type NewProductionError = typeof productionErrors.$inferInsert;

/**
 * BL-9 Slice 1 — Yjs document persistence for the collaborative
 * editor. One row per (organization_id, doc_name); rewritten by the
 * Hocuspocus service (services/collab/) on every debounced commit.
 *
 * See drizzle/0053_yjs_doc.sql and docs/architecture/collab-editor.md.
 *
 * The Next app does not read or write this table in Slice 1 — the
 * Drizzle const exists so the multi-tenant isolation check sees the
 * canonical TS identifier for `yjs_doc`, and so any future server-side
 * access path (e.g. a snapshot/export endpoint) goes through Drizzle
 * with the existing `organizationId` discipline.
 */
export const yjsDocs = pgTable(
  "yjs_doc",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    docName: text("doc_name").notNull(),
    state: bytea("state").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    orgNameUq: uniqueIndex("yjs_doc_org_name_uq").on(
      t.organizationId,
      t.docName,
    ),
    orgUpdatedIdx: index("yjs_doc_org_updated_idx").on(
      t.organizationId,
      t.updatedAt,
    ),
  }),
);

export type YjsDoc = typeof yjsDocs.$inferSelect;
export type NewYjsDoc = typeof yjsDocs.$inferInsert;

// ────────────────────────────────────────────────────────────────────────────
// BL-15 Phase B-3b — super-admin assume-identity sessions.
// ────────────────────────────────────────────────────────────────────────────
// Row-per-session so the super-admin's impersonation is revocable from
// anywhere and the audit trail is permanent. Cookie carries only the id.
// ────────────────────────────────────────────────────────────────────────────
export const superadminImpersonationSessions = pgTable(
  "superadmin_impersonation_session",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    superadminUserId: text("superadmin_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    targetOrganizationId: uuid("target_organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    activeByUserIdx: index("idx_superadmin_imp_active_by_user")
      .on(t.superadminUserId)
      .where(sql`${t.endedAt} IS NULL`),
    targetIdx: index("idx_superadmin_imp_target").on(t.targetOrganizationId),
  }),
);

export type SuperadminImpersonationSession =
  typeof superadminImpersonationSessions.$inferSelect;
export type NewSuperadminImpersonationSession =
  typeof superadminImpersonationSessions.$inferInsert;

/**
 * BL-15 Phase B-3c — runtime isolation check results.
 *
 * Each row records the outcome of a superadmin-triggered probe that
 * verifies a tenant's data is still isolated from the rest of the
 * database. `details` is a per-table JSON array; `total / passed /
 * failed / skipped` summarise the run. A failed row is a real
 * security finding — the operator should investigate immediately.
 */
export type IsolationCheckProbeDetail = {
  table: string;
  status: "pass" | "fail" | "skipped";
  attackerOrganizationId?: string;
  attackerRowIdsSampled?: number;
  rowsLeaked?: number;
  reason?: string;
};

export const isolationCheckResults = pgTable(
  "isolation_check_result",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    triggeredByUserId: text("triggered_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    triggeredAt: timestamp("triggered_at").notNull().defaultNow(),
    totalChecks: integer("total_checks").notNull().default(0),
    passedChecks: integer("passed_checks").notNull().default(0),
    failedChecks: integer("failed_checks").notNull().default(0),
    skippedChecks: integer("skipped_checks").notNull().default(0),
    details: jsonb("details")
      .$type<IsolationCheckProbeDetail[]>()
      .notNull()
      .default([]),
    notes: text("notes").notNull().default(""),
  },
  (t) => ({
    orgIdIdx: index("isolation_check_result_org_id_idx").on(
      t.organizationId,
      t.triggeredAt,
    ),
  }),
);

export type IsolationCheckResult = typeof isolationCheckResults.$inferSelect;
export type NewIsolationCheckResult = typeof isolationCheckResults.$inferInsert;

/**
 * BL-AIP-4c — durable background jobs.
 *
 * One row per solicitation parse, companion-document parse or proposal
 * harvest. The request enqueues the row and starts it at once
 * (`runDurable` in `src/lib/jobs.ts`); the jobs cron re-runs rows whose
 * instance died mid-run from the stored file bytes, backs off between
 * attempts and marks a row failed after `maxAttempts`. `resourceId` is
 * the row the job acts on; `payload` carries anything else the handler
 * needs. Migration 0085.
 */
export const backgroundJobKindEnum = pgEnum("background_job_kind", [
  "solicitation_parse",
  "solicitation_document_parse",
  "proposal_harvest",
  // BL-AIX Phase 0c — one row per section of a server-side auto-draft (drizzle/0113).
  "section_auto_draft",
  // BL-STAB-2e — a knowledge-base file's text extraction (drizzle/0133).
  "knowledge_artifact_extract",
  // BL-SCOUT-INBOX — the bids in an email a portal sent the company (drizzle/0148).
  "inbound_email_parse",
  // BL-SCOUT-FILES — a new opportunity's SAM.gov attachments, downloaded at once (drizzle/0153).
  "sam_notice_files",
  // BL-NAV-LIFECYCLE 5b-1b — the web research step before "draft all sections" (drizzle/0172).
  "proposal_research",
  // BL-NAV-LIFECYCLE 6b — a submission sent from the portal, once (drizzle/0178).
  "submission_send",
  // BL-NAV-LIFECYCLE 6c — a reply to a submission, read and filed (drizzle/0179).
  "submission_reply_parse",
  // BL-STAB-15 part 1 — AI work a person started, run after the click returns (drizzle/0189).
  "opportunity_analysis",
  "capability_matrix_build",
  // BL-STAB-15 part 2a — the pursuit brief, Suggest answers, the document review and its questionnaire (drizzle/0190).
  "opportunity_brief",
  "capability_suggest",
  "solicitation_review",
  "solicitation_questions",
  // BL-STAB-15 part 2b — the charter's "Draft with ForgeAXI" and the pipeline brief (drizzle/0191).
  "charter_draft",
  "pipeline_brief",
  // BL-STAB-15 part 3a — Build outline, Scan now, Mine into Brain and the round debrief (drizzle/0192).
  "proposal_outline",
  "proposal_scan",
  "proposal_mine",
  "review_summary",
  // BL-STAB-15 part 3b — a proposal's PDF, Word and crosswalk exports (drizzle/0193).
  "proposal_pdf",
  "proposal_docx",
  "proposal_crosswalk",
  // BL-STAB-15 part 3c — the Outcome tab's protest check, competitor analysis and Draft lessons (drizzle/0194).
  "proposal_protest",
  "proposal_winner",
  "proposal_lessons",
  // BL-STAB-15 part 3d — the compliance pre-flight (drizzle/0195).
  "proposal_preflight",
  // BL-STAB-15 part 4a — the Scout's searches and "Read the bids" (drizzle/0196).
  "scout_run",
  "inbound_email_read",
  // BL-CREATE-UPLOAD part 2 — Create's "Analyze" (drizzle/0200).
  "solicitation_read",
  // BL-STAB-15 part 5b — the knowledge base's long buttons (drizzle/0214).
  "knowledge_extraction",
  "knowledge_embed",
  "knowledge_reclassify",
  "knowledge_embed_entries",
  "knowledge_embed_artifacts",
  // BL-STAB-15 part 5b-2 — "Approve all N" (drizzle/0215).
  "knowledge_approve_all",
  // BL-STAB-15 part 5c — Settings' "Build the model" and "Run eval" (drizzle/0216).
  "company_model_build",
  "golden_eval",
  // BL-SCOUT-PORTAL-LOGIN part 2a — a portal's sign-in and read (drizzle/0219).
  "portal_read",
  // BL-STAB-5b — Q&A "Suggest changes" (drizzle/0227).
  "qa_suggest",
]);

export const backgroundJobStatusEnum = pgEnum("background_job_status", [
  "queued",
  "running",
  "done",
  "failed",
]);

export const backgroundJobs = pgTable(
  "background_job",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    kind: backgroundJobKindEnum("kind").notNull(),
    /** The solicitation / document / proposal the job acts on. */
    resourceId: uuid("resource_id").notNull(),
    payload: jsonb("payload")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    status: backgroundJobStatusEnum("status").notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    error: text("error").notNull().default(""),
    /** BL-STAB-15 — what the ribbon says when it is done and where it links; never AI text (drizzle/0189). */
    result: jsonb("result").$type<{ message?: string; href?: string }>().notNull().default({}),
    /** BL-STAB-15 — when the person who started it dismissed or followed the ribbon. */
    seenAt: timestamp("seen_at", { withTimezone: true }),
    requestedByUserId: text("requested_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgCreatedIdx: index("background_job_org_created_idx").on(t.organizationId, t.createdAt),
    resourceIdx: index("background_job_resource_idx").on(t.kind, t.resourceId),
    openIdx: index("background_job_open_idx")
      .on(t.status, t.nextAttemptAt)
      .where(sql`${t.status} IN ('queued', 'running')`),
    // BL-STAB-2d — at most one open job per record (0132): enqueueJob inserts ON CONFLICT DO NOTHING.
    oneOpenIdx: uniqueIndex("background_job_one_open_idx")
      .on(t.organizationId, t.kind, t.resourceId)
      .where(sql`${t.status} IN ('queued', 'running')`),
  }),
);

export type BackgroundJob = typeof backgroundJobs.$inferSelect;
export type NewBackgroundJob = typeof backgroundJobs.$inferInsert;
export type BackgroundJobKind = (typeof backgroundJobKindEnum.enumValues)[number];
export type BackgroundJobStatus = (typeof backgroundJobStatusEnum.enumValues)[number];

/**
 * BL-AIP-5b — golden eval runs. The drafter re-drafts sections of WON
 * proposals from the solicitation context alone and each draft is
 * scored against the text that won (`src/lib/golden-score.ts`). Rows
 * are keyed by the drafter's prompt version and model so a prompt
 * change is comparable to the previous one. Migration 0086.
 */
export type AiEvalCaseResult = {
  proposalId: string;
  sectionId: string;
  sectionTitle: string;
  sectionKind: string;
  agency: string;
  goldenWords: number;
  draftWords: number;
  score: number;
  termCoverage: number;
  lengthFit: number;
  specificity: number;
  placeholderRate: number;
  themeCoverage: number | null;
  error?: string;
};

export const aiEvalRuns = pgTable(
  "ai_eval_run",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    feature: text("feature").notNull().default("section_draft"),
    promptVersion: text("prompt_version").notNull().default(""),
    model: text("model").notNull().default(""),
    /** BL-AIX Phase 1i-2 — the candidate model the drafter was asked to use; "" = the routed default. */
    requestedModel: text("requested_model").notNull().default(""),
    caseCount: integer("case_count").notNull().default(0),
    meanScore: real("mean_score").notNull().default(0),
    results: jsonb("results")
      .$type<AiEvalCaseResult[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    stubbed: boolean("stubbed").notNull().default(false),
    requestedByUserId: text("requested_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgCreatedIdx: index("ai_eval_run_org_created_idx").on(t.organizationId, t.createdAt),
  }),
);

export type AiEvalRun = typeof aiEvalRuns.$inferSelect;
export type NewAiEvalRun = typeof aiEvalRuns.$inferInsert;

// BL-AIX Phase 1h-2 — an expert's 1-5 rating of one golden-eval draft on
// the judge's rubric; one per expert per draft. Calibrates the judge.
export const aiEvalRatings = pgTable(
  "ai_eval_rating",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    runId: uuid("run_id")
      .notNull()
      .references(() => aiEvalRuns.id, { onDelete: "cascade" }),
    sectionId: uuid("section_id").notNull(),
    raterUserId: text("rater_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    scores: jsonb("scores").$type<Record<string, number>>().notNull().default(sql`'{}'::jsonb`),
    overall: integer("overall").notNull(),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgRunIdx: index("ai_eval_rating_org_run_idx").on(t.organizationId, t.runId),
    oneRatingIdx: uniqueIndex("ai_eval_rating_run_section_rater_idx").on(t.runId, t.sectionId, t.raterUserId),
  }),
);

export type AiEvalRating = typeof aiEvalRatings.$inferSelect;

// BL-AIX Phase 2c — a person's verdict on an extracted requirement,
// keyed by the wording intake produced so it survives a re-parse, and
// kept as labelled data for this organization only (drizzle/0124).
export const requirementCorrections = pgTable(
  "requirement_correction",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    solicitationId: uuid("solicitation_id")
      .notNull()
      .references(() => solicitations.id, { onDelete: "cascade" }),
    /** "" for the solicitation's own clauses, else the companion document's id. */
    docKey: text("doc_key").notNull().default(""),
    originalKey: text("original_key").notNull(),
    action: text("action").$type<import("@/lib/requirement-review").ReviewAction>().notNull(),
    original: jsonb("original").$type<Partial<Pick<SolicitationRequirement, "kind" | "text" | "ref">>>().notNull().default(sql`'{}'::jsonb`),
    corrected: jsonb("corrected").$type<Partial<Pick<SolicitationRequirement, "kind" | "text" | "ref">>>().notNull().default(sql`'{}'::jsonb`),
    promptVersion: text("prompt_version").notNull().default(""),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    oneVerdictIdx: uniqueIndex("requirement_correction_org_sol_doc_key_idx").on(t.organizationId, t.solicitationId, t.docKey, t.originalKey),
  }),
);

export type RequirementCorrection = typeof requirementCorrections.$inferSelect;

// BL-AIX Phase 1h-1 — one run of the Brain retrieval eval for a tenant:
// sections of its own won proposals searched the way the drafter
// searches, scored by whether their winning text comes back.
export const retrievalEvalRuns = pgTable(
  "retrieval_eval_run",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    /** BRAIN_RETRIEVAL_VERSION at run time. */
    retrievalVersion: text("retrieval_version").notNull().default(""),
    embeddingProvider: text("embedding_provider").notNull().default(""),
    caseCount: integer("case_count").notNull().default(0),
    summary: jsonb("summary").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    results: jsonb("results").$type<Record<string, unknown>[]>().notNull().default(sql`'[]'::jsonb`),
    /** Query embeddings were stubbed: only the full-text half ranked. */
    stubbed: boolean("stubbed").notNull().default(false),
    requestedByUserId: text("requested_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgCreatedIdx: index("retrieval_eval_run_org_created_idx").on(t.organizationId, t.createdAt),
  }),
);

export type RetrievalEvalRun = typeof retrievalEvalRuns.$inferSelect;

/**
 * BL-AIX Phase 1e — the extraction gold set (migration 0115). Public
 * SAM.gov RFPs annotated with what a correct extraction must find, the
 * annotations reviewed by the owner's proposal expert. A platform asset
 * managed under /admin: no organization_id, no tenant data, used only to
 * measure extraction accuracy and never trained on.
 */
export type GoldDocFile = { name: string; chars: number; note?: string };

/** BL-AIX Phase 1e-2 — progress of the AI draft of a document's annotations (migration 0116). */
export type GoldAiDraftState = {
  doneChars?: number;
  windowsDone?: number;
  windowsFailed?: number;
  proposed?: number;
  duplicates?: number;
  model?: string;
  promptVersion?: string;
  updatedAt?: string;
};

export const extractionGoldDocs = pgTable(
  "extraction_gold_doc",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    noticeId: text("notice_id").notNull().default(""),
    solicitationNumber: text("solicitation_number").notNull().default(""),
    sourceUrl: text("source_url").notNull().default(""),
    files: jsonb("files").$type<GoldDocFile[]>().notNull().default(sql`'[]'::jsonb`),
    rawText: text("raw_text").notNull().default(""),
    /** draft → in_review → approved. */
    status: text("status").notNull().default("draft"),
    notes: text("notes").notNull().default(""),
    aiDraft: jsonb("ai_draft").$type<GoldAiDraftState>().notNull().default(sql`'{}'::jsonb`),
    createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    approvedByUserId: text("approved_by_user_id").references(() => users.id, { onDelete: "set null" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    noticeIdx: uniqueIndex("extraction_gold_doc_notice_idx").on(t.noticeId).where(sql`${t.noticeId} <> ''`),
  }),
);

export const extractionGoldItems = pgTable(
  "extraction_gold_item",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    docId: uuid("doc_id")
      .notNull()
      .references(() => extractionGoldDocs.id, { onDelete: "cascade" }),
    /** requirement | page_limit | eval_factor. */
    kind: text("kind").notNull(),
    ref: text("ref").notNull().default(""),
    text: text("text").notNull(),
    /** A page limit's number and format, or an evaluation factor's relative importance. */
    value: text("value").notNull().default(""),
    /** Order of evaluation factors (1 = most important); 0 elsewhere. */
    position: integer("position").notNull().default(0),
    /** ai | expert. */
    origin: text("origin").notNull().default("expert"),
    /** proposed | approved | rejected. */
    status: text("status").notNull().default("proposed"),
    reviewedByUserId: text("reviewed_by_user_id").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    docIdx: index("extraction_gold_item_doc_idx").on(t.docId, t.kind, t.position),
  }),
);

export type ExtractionGoldDoc = typeof extractionGoldDocs.$inferSelect;
export type ExtractionGoldItem = typeof extractionGoldItems.$inferSelect;

/**
 * BL-AIX Phase 1e-3 — one run of the live extraction over the approved
 * gold documents (migration 0117). Shapes of `cursor`, `results` and
 * `summary` live in src/lib/extraction-eval-logic.ts.
 */
export const extractionEvalRuns = pgTable(
  "extraction_eval_run",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** running → done | failed. */
    status: text("status").notNull().default("running"),
    promptVersions: jsonb("prompt_versions").$type<Record<string, string>>().notNull().default(sql`'{}'::jsonb`),
    model: text("model").notNull().default(""),
    /** BL-AIX Phase 1i-2 — the candidate model the run was asked to use; "" = the routed default. */
    requestedModel: text("requested_model").notNull().default(""),
    docIds: jsonb("doc_ids").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    cursor: jsonb("cursor").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    results: jsonb("results").$type<unknown[]>().notNull().default(sql`'[]'::jsonb`),
    summary: jsonb("summary").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    error: text("error").notNull().default(""),
    startedByUserId: text("started_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => ({
    createdIdx: index("extraction_eval_run_created_idx").on(t.createdAt),
  }),
);

export type ExtractionEvalRun = typeof extractionEvalRuns.$inferSelect;

/**
 * BL-AIP-7a — stored, grounded, graded briefs. One row per generated
 * pursuit or pipeline brief: the snapshot it was written from, the
 * model's structured take, the reader's feedback and, once the
 * opportunity closes, the outcome and grade. `signals` holds key
 * signals (pursuit) or risks (pipeline); `nextActions` holds next
 * actions (pursuit) or priorities (pipeline). Migration 0088.
 */
export const aiBriefKindEnum = pgEnum("ai_brief_kind", ["pursuit", "pipeline"]);

export const aiBriefs = pgTable(
  "ai_brief",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    kind: aiBriefKindEnum("kind").notNull(),
    opportunityId: uuid("opportunity_id").references(() => opportunities.id, {
      onDelete: "cascade",
    }),
    promptVersion: text("prompt_version").notNull().default(""),
    model: text("model").notNull().default(""),
    stubbed: boolean("stubbed").notNull().default(false),
    snapshotKey: text("snapshot_key").notNull().default(""),
    snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull().default({}),
    text: text("text").notNull().default(""),
    /** pursue | watch | no_bid (pursuit briefs only). */
    recommendation: text("recommendation"),
    /** 0..1 */
    confidence: real("confidence"),
    signals: jsonb("signals").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    nextActions: jsonb("next_actions").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    /** useful | not_useful */
    feedback: text("feedback"),
    feedbackUserId: text("feedback_user_id").references(() => users.id, { onDelete: "set null" }),
    feedbackAt: timestamp("feedback_at", { withTimezone: true }),
    /** won | lost | no_bid, set when the opportunity closes. */
    outcome: text("outcome"),
    /** correct | wrong | inconclusive */
    grade: text("grade"),
    gradedAt: timestamp("graded_at", { withTimezone: true }),
    requestedByUserId: text("requested_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgCreatedIdx: index("ai_brief_org_created_idx").on(t.organizationId, t.createdAt),
    opportunityIdx: index("ai_brief_opportunity_idx").on(t.opportunityId, t.createdAt),
  }),
);

export type AiBrief = typeof aiBriefs.$inferSelect;
export type NewAiBrief = typeof aiBriefs.$inferInsert;
export type AiBriefKind = (typeof aiBriefKindEnum.enumValues)[number];

/**
 * BL-AIP-7b — the nightly scout.
 *
 * `scout_profile` holds a tenant's scout settings (one optional row;
 * defaults apply without one). `scout_run` records each nightly or
 * manual run. `scout_candidate` is a SAM.gov notice, or an expiring
 * award from the watchlist, that the scout found: the grounding
 * signals, the heuristic fit score, the model's triage and the human
 * decision that grades it. Every row carries organization_id.
 * Migration 0089.
 */
export const scoutCandidateStatusEnum = pgEnum("scout_candidate_status", [
  "new",
  "imported",
  "dismissed",
]);

export const scoutCandidateSourceEnum = pgEnum("scout_candidate_source", [
  "org_naics",
  "keyword",
  "watchlist_award",
  // BL-SCOUT-INBOX — a bid read from an email a portal sent the company (drizzle/0148).
  "portal_email",
  // BL-SCOUT-PORTAL-LOGIN part 2b — read from a portal ForgeAXI signed in to (drizzle/0220).
  "portal_login",
]);

export const scoutProfiles = pgTable("scout_profile", {
  organizationId: uuid("organization_id")
    .primaryKey()
    .references(() => organizations.id, { onDelete: "cascade" }),
  enabled: boolean("enabled").notNull().default(true),
  keywords: text("keywords").array().notNull().default(sql`ARRAY[]::text[]`),
  extraNaics: text("extra_naics").array().notNull().default(sql`ARRAY[]::text[]`),
  postedDaysBack: integer("posted_days_back").notNull().default(3),
  /** BL-SCOUT-AGENCY — the agencies the company wants finds from (drizzle/0182). */
  focusAgencies: text("focus_agencies").array().notNull().default(sql`ARRAY[]::text[]`),
  /** BL-SCOUT-AGENCY — "prefer": focus agencies rank higher; "only": other agencies' notices are left out. */
  agencyMode: text("agency_mode").notNull().default("prefer"),
  /** BL-SCOUT-WHY part 2 — NAICS codes whose SAM.gov notices are left out (drizzle/0186). */
  excludedNaics: text("excluded_naics").array().notNull().default(sql`ARRAY[]::text[]`),
  /** BL-SCOUT-WHY part 2 — agencies whose SAM.gov notices are left out. */
  excludedAgencies: text("excluded_agencies").array().notNull().default(sql`ARRAY[]::text[]`),
  /** BL-SCOUT-WHY part 2 — leave out notices set aside for a status the company does not hold. */
  skipIneligibleSetAsides: boolean("skip_ineligible_set_asides").notNull().default(false),
  /** BL-SCOUT-WHY part 2 — suggestions an admin declined, with the count each had then. */
  suggestionsDeclined: jsonb("suggestions_declined").$type<{ key: string; count: number; at: string }[]>().notNull().default(sql`'[]'::jsonb`),
  lastRunAt: timestamp("last_run_at", { withTimezone: true }),
  /** BL-SCOUT-LEARN — an org admin can switch learning from outcomes off (drizzle/0169). */
  learningEnabled: boolean("learning_enabled").notNull().default(true),
  /** BL-SCOUT-LEARN — a reset: outcomes at or before this are no longer read (nothing is deleted). */
  learningResetAt: timestamp("learning_reset_at", { withTimezone: true }),
  updatedByUserId: text("updated_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * BL-STAB-7b — a company's own SAM.gov API key, one row per company. The
 * key is stored only as AES-256-GCM ciphertext bound to the organization
 * (src/lib/secret-box.ts); last4 is for display. Status records what
 * SAM.gov last said about the key ("ok", "invalid", "forbidden",
 * "rate_limited").
 */
export const organizationSamgovKeys = pgTable("organization_samgov_key", {
  organizationId: uuid("organization_id")
    .primaryKey()
    .references(() => organizations.id, { onDelete: "cascade" }),
  ciphertext: text("ciphertext").notNull(),
  keyId: varchar("key_id", { length: 16 }).notNull(),
  last4: varchar("last4", { length: 4 }).notNull(),
  status: varchar("status", { length: 16 }).notNull().default("ok"),
  statusAt: timestamp("status_at", { withTimezone: true }).notNull().defaultNow(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  setByUserId: text("set_by_user_id").references(() => users.id, { onDelete: "set null" }),
  setAt: timestamp("set_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export type OrganizationSamgovKey = typeof organizationSamgovKeys.$inferSelect;

/**
 * BL-SCOUT-PORTAL-LOGIN phase 1 (drizzle/0217) — a procurement portal the
 * company holds an account on (Settings → Portals). The username,
 * password and kept cookies are secret-box ciphertexts (purpose
 * `portal_credential`, bound to the company and this row's id); nothing
 * but the reader may decrypt them, and no screen returns them. A removed
 * portal keeps its row (its finds will point at it) with the secrets
 * cleared.
 */
export const organizationPortals = pgTable(
  "organization_portal",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind").$type<"state" | "osdbu" | "local" | "university" | "other">().notNull().default("other"),
    signInUrl: text("sign_in_url").notNull(),
    host: text("host").notNull(),
    status: text("status")
      .$type<"ready" | "waiting_code" | "needs_attention" | "manual" | "paused" | "refused">()
      .notNull()
      .default("ready"),
    statusDetail: text("status_detail").notNull().default(""),
    robotsFinding: text("robots_finding").$type<"allowed" | "forbidden" | "unknown">().notNull().default("unknown"),
    robotsDetail: text("robots_detail").notNull().default(""),
    robotsCheckedAt: timestamp("robots_checked_at", { withTimezone: true }),
    usernameCiphertext: text("username_ciphertext"),
    passwordCiphertext: text("password_ciphertext"),
    cookiesCiphertext: text("cookies_ciphertext"),
    keyId: varchar("key_id", { length: 16 }),
    usernameHint: varchar("username_hint", { length: 8 }).notNull().default(""),
    credentialSetAt: timestamp("credential_set_at", { withTimezone: true }),
    credentialSetByUserId: text("credential_set_by_user_id").references(() => users.id, { onDelete: "set null" }),
    termsConfirmedAt: timestamp("terms_confirmed_at", { withTimezone: true }).notNull(),
    termsConfirmedByUserId: text("terms_confirmed_by_user_id").references(() => users.id, { onDelete: "set null" }),
    termsSentence: text("terms_sentence").notNull(),
    lastReadAt: timestamp("last_read_at", { withTimezone: true }),
    lastReadFinds: integer("last_read_finds"),
    // Part 2a (drizzle/0219): the last sign-in's outcome, and when the kept cookies were saved.
    lastSignInAt: timestamp("last_sign_in_at", { withTimezone: true }),
    lastSignInOutcome: text("last_sign_in_outcome").$type<"signed_in" | "failed" | "code_asked" | "captcha" | "no_form" | "timeout" | "error">(),
    cookiesSavedAt: timestamp("cookies_saved_at", { withTimezone: true }),
    // Part 2b (drizzle/0220): the list of open opportunities, found by the AI or pasted by an admin.
    listUrl: text("list_url"),
    listUrlSource: text("list_url_source").$type<"found" | "admin">(),
    listUrlSetAt: timestamp("list_url_set_at", { withTimezone: true }),
    // Part 3b (drizzle/0221): a browser kept open while an admin types a one-time
    // code: where to reach it (encrypted), when the wait began and ends, and
    // whether the sign-in was a test or a read. Never the code.
    codeBrowserCiphertext: text("code_browser_ciphertext"),
    codeAskedAt: timestamp("code_asked_at", { withTimezone: true }),
    codeExpiresAt: timestamp("code_expires_at", { withTimezone: true }),
    codeMode: text("code_mode").$type<"test" | "read">(),
    // Part 1b (drizzle/0218) — the portal's written permission, filed from an upload.
    permissionStorageKey: text("permission_storage_key"),
    permissionFileName: text("permission_file_name"),
    permissionUploadId: uuid("permission_upload_id"),
    permissionUploadedAt: timestamp("permission_uploaded_at", { withTimezone: true }),
    permissionUploadedByUserId: text("permission_uploaded_by_user_id").references(() => users.id, { onDelete: "set null" }),
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    removedByUserId: text("removed_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("organization_portal_org_idx").on(t.organizationId, t.removedAt),
    liveUrlUq: uniqueIndex("organization_portal_live_url_uq")
      .on(t.organizationId, sql`lower(${t.signInUrl})`)
      .where(sql`${t.removedAt} IS NULL`),
  }),
);
export type OrganizationPortal = typeof organizationPortals.$inferSelect;

export const scoutRuns = pgTable(
  "scout_run",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    /** cron | manual */
    trigger: text("trigger").notNull().default("cron"),
    searches: integer("searches").notNull().default(0),
    found: integer("found").notNull().default(0),
    created: integer("created").notNull().default(0),
    triaged: integer("triaged").notNull().default(0),
    skippedGated: integer("skipped_gated").notNull().default(0),
    errors: integer("errors").notNull().default(0),
    stubbed: boolean("stubbed").notNull().default(false),
    /** BL-SCOUT-FIT — weak-fit finds set aside (kept, counted) this run. */
    weakHidden: integer("weak_hidden").notNull().default(0),
    /** BL-SCOUT-LEARN — the outcomes the run learned from (0 = not acting). */
    learnedFrom: integer("learned_from").notNull().default(0),
    note: text("note").notNull().default(""),
    requestedByUserId: text("requested_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => ({
    orgStartedIdx: index("scout_run_org_started_idx").on(t.organizationId, t.startedAt),
  }),
);

export const scoutCandidates = pgTable(
  "scout_candidate",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    runId: uuid("run_id").references(() => scoutRuns.id, { onDelete: "set null" }),
    source: scoutCandidateSourceEnum("source").notNull(),
    status: scoutCandidateStatusEnum("status").notNull().default("new"),
    /** SAM.gov notice id, or `award:<usaspending id>` for a watchlisted award. */
    noticeId: text("notice_id").notNull(),
    title: text("title").notNull().default(""),
    agency: text("agency").notNull().default(""),
    office: text("office").notNull().default(""),
    solicitationNumber: text("solicitation_number").notNull().default(""),
    noticeType: text("notice_type").notNull().default(""),
    setAside: text("set_aside").notNull().default(""),
    naicsCode: text("naics_code").notNull().default(""),
    pscCode: text("psc_code").notNull().default(""),
    incumbent: text("incumbent").notNull().default(""),
    postedAt: timestamp("posted_at", { mode: "date" }),
    responseDueAt: timestamp("response_due_at", { mode: "date" }),
    placeOfPerformance: text("place_of_performance").notNull().default(""),
    description: text("description").notNull().default(""),
    uiLink: text("ui_link").notNull().default(""),
    /** BL-STAB-10d — the keyword the find was kept for (its title, agency, description or an earlier notice's); "" when none. */
    matchedKeyword: text("matched_keyword").notNull().default(""),
    /** BL-SCOUT-INBOX — the portal email this find was read from (drizzle/0148). */
    inboundEmailId: uuid("inbound_email_id").references((): AnyPgColumn => inboundEmails.id, { onDelete: "set null" }),
    // BL-SCOUT-PORTAL-LOGIN part 2b: the portal a `portal_login` find was read from (drizzle/0220).
    portalId: uuid("portal_id").references((): AnyPgColumn => organizationPortals.id, { onDelete: "set null" }),
    /** 0..100 heuristic fit before the model's take. */
    fitScore: integer("fit_score").notNull().default(0),
    signals: jsonb("signals").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    /** BL-SCOUT-FIT — the closest capability's similarity, 0..100; null = not scored (drizzle/0168). */
    capabilityFit: integer("capability_fit"),
    /** strong | related | weak; null = not scored. Weak finds are kept, counted and left out of the default view. */
    capabilityBand: text("capability_band"),
    capabilityBasis: text("capability_basis").notNull().default(""),
    /** BL-SCOUT-LEARN — the learned adjustment to fit_score (±10); null = learning was not acting (drizzle/0169). */
    affinity: integer("affinity"),
    /** pursue | watch | skip; null until triaged. */
    recommendation: text("recommendation"),
    /** 0..1 */
    confidence: real("confidence"),
    rationale: text("rationale").notNull().default(""),
    nextActions: jsonb("next_actions").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    promptVersion: text("prompt_version").notNull().default(""),
    model: text("model").notNull().default(""),
    stubbed: boolean("stubbed").notNull().default(false),
    /** BL-AIX Phase 1g-2 — the batch its triage is waiting on; null once read or when triaged live. */
    triageBatchId: uuid("triage_batch_id").references(() => aiBatches.id, { onDelete: "set null" }),
    /** correct | wrong | inconclusive, set by the human decision. */
    grade: text("grade"),
    /** BL-SCOUT-WHY — why it was set aside: a key of SCOUT_DISMISS_REASONS; null = added, or set aside before reasons existed (drizzle/0185). */
    dismissReason: text("dismiss_reason"),
    /** The optional one-line note given with the reason. */
    dismissNote: text("dismiss_note").notNull().default(""),
    decidedByUserId: text("decided_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    opportunityId: uuid("opportunity_id").references(() => opportunities.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgNoticeIdx: uniqueIndex("scout_candidate_org_notice_idx").on(t.organizationId, t.noticeId),
    orgStatusCreatedIdx: index("scout_candidate_org_status_created_idx").on(
      t.organizationId,
      t.status,
      t.createdAt,
    ),
  }),
);

export type ScoutProfile = typeof scoutProfiles.$inferSelect;
export type ScoutRun = typeof scoutRuns.$inferSelect;
export type ScoutCandidate = typeof scoutCandidates.$inferSelect;
export type NewScoutCandidate = typeof scoutCandidates.$inferInsert;
export type ScoutCandidateStatus = (typeof scoutCandidateStatusEnum.enumValues)[number];
export type ScoutCandidateSource = (typeof scoutCandidateSourceEnum.enumValues)[number];

// BL-STAB-2b — the upload ledger: every object key the server signs for a
// browser upload straight to storage. Mirrors drizzle/0125_file_upload.sql.
export const fileUploads = pgTable(
  "file_upload",
  {
    /** crypto.randomUUID() in code; also the last segment of the storage key. */
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    /** Only this user may complete, claim or cancel the upload. */
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    purpose: text("purpose").$type<import("@/lib/upload-policy").UploadPurpose>().notNull(),
    status: text("status").$type<import("@/lib/upload-policy").UploadStatus>().notNull().default("pending"),
    transport: text("transport").$type<"direct" | "proxy">().notNull().default("direct"),
    storageKey: text("storage_key").notNull(),
    /** Sanitised display name; never part of a key. */
    fileName: text("file_name").notNull(),
    declaredFormat: text("declared_format").$type<import("@/lib/upload-policy").UploadFormat>().notNull(),
    detectedFormat: text("detected_format").notNull().default(""),
    /** The content type the upload link was signed with (an image's subtype from its bytes once verified). */
    contentType: text("content_type").notNull(),
    declaredSize: bigint("declared_size", { mode: "number" }).notNull(),
    storedSize: bigint("stored_size", { mode: "number" }),
    etag: text("etag").notNull().default(""),
    /** The browser's Origin at intent, for diagnosing CORS. */
    origin: text("origin").notNull().default(""),
    resourceType: text("resource_type").$type<import("@/lib/upload-policy").UploadResourceType | "">().notNull().default(""),
    /** Allocated at claim, so a repeated claim reuses the same record id. */
    resourceId: uuid("resource_id"),
    failureReason: text("failure_reason").notNull().default(""),
    failureDetail: text("failure_detail").notNull().default(""),
    putAttempts: integer("put_attempts").notNull().default(0),
    purgeAttempts: integer("purge_attempts").notNull().default(0),
    urlExpiresAt: timestamp("url_expires_at", { withTimezone: true }).notNull(),
    /** When the object is due to be deleted; null while a record keeps it. */
    purgeAfter: timestamp("purge_after", { withTimezone: true }),
    storedAt: timestamp("stored_at", { withTimezone: true }),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    purgedAt: timestamp("purged_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    storageKeyIdx: uniqueIndex("file_upload_storage_key_idx").on(t.storageKey),
    orgCreatedIdx: index("file_upload_org_created_idx").on(t.organizationId, t.createdAt),
    orgUserStatusIdx: index("file_upload_org_user_status_idx").on(t.organizationId, t.userId, t.status),
    orgResourceIdx: index("file_upload_org_resource_idx").on(t.organizationId, t.resourceType, t.resourceId),
    purgeIdx: index("file_upload_purge_idx")
      .on(t.purgeAfter)
      .where(sql`"purge_after" IS NOT NULL AND "purged_at" IS NULL`),
    // BL-STAB-2d — the sweeper removes rows 90 days after their object (0131).
    purgedIdx: index("file_upload_purged_idx")
      .on(t.purgedAt)
      .where(sql`"purged_at" IS NOT NULL`),
  }),
);

export type FileUpload = typeof fileUploads.$inferSelect;
export type NewFileUpload = typeof fileUploads.$inferInsert;

// ─────────────────────────────────────────────────────────────────────
// BL-SCOUT-INBOX — a company's bid email address and what portals send
// to it (drizzle/0147). Mail for the companies' addresses lands in FORGE's
// shared Exchange mailbox, read through Microsoft Graph; each email is kept
// once per Internet Message-ID, the message and attachments in storage.
// ─────────────────────────────────────────────────────────────────────

// proposal_reply (BL-NAV-LIFECYCLE 6c, drizzle/0179): mail to an opportunity's own address, shown on its Deliver tab.
export const inboundEmailKindEnum = pgEnum("inbound_email_kind", ["unknown", "bid_alert", "account", "other", "proposal_reply"]);
export const inboundEmailStatusEnum = pgEnum("inbound_email_status", ["received", "parsed", "failed", "ignored"]);

export const inboundAddresses = pgTable(
  "inbound_address",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    /** Lower case, before the @. */
    localPart: text("local_part").notNull(),
    /** "" is FORGE's inbound domain; a company's own verified domain comes in a later phase. */
    domain: text("domain").notNull().default(""),
    createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    disabledAt: timestamp("disabled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("inbound_address_org_idx").on(t.organizationId, t.createdAt),
    localDomainUidx: uniqueIndex("inbound_address_local_domain_uidx").on(t.localPart, t.domain),
  }),
);

export type InboundAttachment = { name: string; contentType: string; size: number };

export const inboundEmails = pgTable(
  "inbound_email",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    addressId: uuid("address_id").references(() => inboundAddresses.id, { onDelete: "set null" }),
    /** "exchange": FORGE's shared mailbox, read through Microsoft Graph (drizzle/0149). */
    provider: text("provider").notNull().default("exchange"),
    providerMessageId: text("provider_message_id").notNull(),
    fromAddress: text("from_address").notNull().default(""),
    fromName: text("from_name").notNull().default(""),
    toAddress: text("to_address").notNull().default(""),
    subject: text("subject").notNull().default(""),
    textPreview: text("text_preview").notNull().default(""),
    links: jsonb("links").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    spf: text("spf").notNull().default(""),
    dkim: text("dkim").notNull().default(""),
    /** SPF or DKIM passed for the sender's domain. */
    authenticated: boolean("authenticated").notNull().default(false),
    kind: inboundEmailKindEnum("kind").notNull().default("unknown"),
    status: inboundEmailStatusEnum("status").notNull().default("received"),
    /** The message as FORGE stores it (JSON), its attachments beside it, in storage. */
    storagePath: text("storage_path").notNull().default(""),
    rawSize: integer("raw_size").notNull().default(0),
    attachments: jsonb("attachments").$type<InboundAttachment[]>().notNull().default(sql`'[]'::jsonb`),
    bidsFound: integer("bids_found").notNull().default(0),
    error: text("error").notNull().default(""),
    /** BL-NAV-LIFECYCLE 6c — a proposal_reply's opportunity and the submission it answers (drizzle/0179). */
    opportunityId: uuid("opportunity_id").references(() => opportunities.id, { onDelete: "set null" }),
    submissionId: uuid("submission_id").references(() => proposalSubmissions.id, { onDelete: "set null" }),
    /** What the reply is (src/lib/correspondence-logic.ts REPLY_TYPES), two lines of it, and a date it names (YYYY-MM-DD). */
    replyType: text("reply_type").notNull().default(""),
    replySummary: text("reply_summary").notNull().default(""),
    replyDate: text("reply_date").notNull().default(""),
    /** The sender failed SPF and DKIM, or is not among the submission's recipients. */
    checkSender: boolean("check_sender").notNull().default(false),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgReceivedIdx: index("inbound_email_org_received_idx").on(t.organizationId, t.receivedAt),
    orgOpportunityIdx: index("inbound_email_org_opportunity_idx").on(t.organizationId, t.opportunityId, t.receivedAt),
    providerMsgUidx: uniqueIndex("inbound_email_provider_msg_uidx").on(t.organizationId, t.provider, t.providerMessageId),
  }),
);

export type InboundEmail = typeof inboundEmails.$inferSelect;

/**
 * Decision 3 (owner, 2026-12-11; drizzle/0228) — unread replies per
 * person: one row per (reply, person) once that person opened the reply
 * on the Deliver tab. No row means unread for that person.
 */
export const inboundEmailReads = pgTable(
  "inbound_email_read",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    inboundEmailId: uuid("inbound_email_id")
      .notNull()
      .references(() => inboundEmails.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    readAt: timestamp("read_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    emailUserIdx: uniqueIndex("inbound_email_read_email_user_idx").on(t.inboundEmailId, t.userId),
    orgUserIdx: index("inbound_email_read_org_user_idx").on(t.organizationId, t.userId),
  }),
);

// ─────────────────────────────────────────────────────────────────────
// BL-NAV-LIFECYCLE phase 2a — the Evaluate decision (drizzle/0150): GO,
// NO-GO or PARTNER, each a record kept, with a No-Go's reason and the PWin
// and capability coverage when it was made.
// ─────────────────────────────────────────────────────────────────────

export const opportunityDecisionKindEnum = pgEnum("opportunity_decision_kind", ["go", "no_go", "partner", "plan"]);
export type OpportunityDecisionKind = (typeof opportunityDecisionKindEnum.enumValues)[number];

export const opportunityDecisions = pgTable(
  "opportunity_decision",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    decision: opportunityDecisionKindEnum("decision").notNull(),
    /** A No-Go's category (src/lib/opportunity-decision.ts); "" otherwise. */
    reasonCategory: text("reason_category").notNull().default(""),
    reason: text("reason").notNull().default(""),
    /** The PWin and capability coverage (0..1) when the decision was made. */
    pwin: integer("pwin"),
    coverage: real("coverage"),
    /** BL-NAV-DECIDE — the steps not complete when the decision was made (plain sentences), and the justification given; empty when all were. */
    bypassedSteps: jsonb("bypassed_steps").$type<string[]>().notNull().default([]),
    bypassReason: text("bypass_reason").notNull().default(""),
    decidedByUserId: text("decided_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("opportunity_decision_org_idx").on(t.organizationId, t.createdAt),
    oppIdx: index("opportunity_decision_opp_idx").on(t.opportunityId, t.createdAt),
  }),
);
export type OpportunityDecision = typeof opportunityDecisions.$inferSelect;

/**
 * BL-NAV-LIFECYCLE phase 2b-2 — an opportunity's reports: each Matrix
 * Report (and, in 2c, Analysis Report) saved is a dated snapshot, its own
 * version per opportunity and kind, never overwritten.
 */
export const opportunityReportKindEnum = pgEnum("opportunity_report_kind", ["matrix", "analysis"]);
export type OpportunityReportKind = (typeof opportunityReportKindEnum.enumValues)[number];

export const opportunityReports = pgTable(
  "opportunity_report",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    kind: opportunityReportKindEnum("kind").notNull(),
    version: integer("version").notNull(),
    body: jsonb("body").$type<Record<string, unknown>>().notNull().default({}),
    createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("opportunity_report_org_idx").on(t.organizationId, t.createdAt),
    versionUq: uniqueIndex("opportunity_report_version_uq").on(t.opportunityId, t.kind, t.version),
  }),
);

/**
 * BL-NAV-LIFECYCLE phase 3a — the partners considered for an opportunity
 * in Capture: a company of the organization each, with its source, why it
 * fits, and where it stands. Choosing one lets a PARTNER opportunity move
 * to Plan.
 */
export const opportunityPartnerStatusEnum = pgEnum("opportunity_partner_status", ["candidate", "invited", "answered", "chosen", "declined"]);
export type OpportunityPartnerStatus = (typeof opportunityPartnerStatusEnum.enumValues)[number];

export const opportunityPartners = pgTable(
  "opportunity_partner",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    /** own (your Companies) | database (the partner search) | ai (the AI's shortlist). */
    source: text("source").notNull().default("own"),
    status: opportunityPartnerStatusEnum("status").notNull().default("candidate"),
    reason: text("reason").notNull().default(""),
    chosenByUserId: text("chosen_by_user_id").references(() => users.id, { onDelete: "set null" }),
    chosenAt: timestamp("chosen_at", { withTimezone: true }),
    createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    /** BL-NAV-LIFECYCLE 3c — the partner's own answers to the matrix questions (by question id), its certifications, and when it submitted. */
    partnerAnswers: jsonb("partner_answers").$type<Record<string, PartnerAnswer>>().notNull().default({}),
    certifications: jsonb("certifications").$type<PartnerCertifications>().notNull().default({}),
    /** BL-STAB-13d — which of the answers one of our own people entered for the partner (by question id): who and when. */
    answersEnteredBy: jsonb("answers_entered_by").$type<PartnerAnswersEnteredBy>().notNull().default({}),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("opportunity_partner_org_idx").on(t.organizationId, t.createdAt),
    oppCompanyUq: uniqueIndex("opportunity_partner_opp_company_uq").on(t.opportunityId, t.companyId),
  }),
);

/**
 * BL-NAV-LIFECYCLE phase 3c — a partner's personal link to the matrix
 * questions: emailed to a contact, no FORGE account, 14 days. Only the
 * token's hash is stored; the link is the credential. A new invite for
 * the same partner replaces its earlier unanswered ones.
 */
export const opportunityPartnerInvites = pgTable(
  "opportunity_partner_invite",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    partnerId: uuid("partner_id")
      .notNull()
      .references(() => opportunityPartners.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    contactName: text("contact_name").notNull().default(""),
    /** sha256 of the link's token; null once the sweep retired an expired link (BL-NAV-LIFECYCLE 3c-3, migration 0158). */
    tokenHash: text("token_hash"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    emailedAt: timestamp("emailed_at", { withTimezone: true }),
    openedAt: timestamp("opened_at", { withTimezone: true }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tokenUq: uniqueIndex("opportunity_partner_invite_token_uq").on(t.tokenHash),
    partnerIdx: index("opportunity_partner_invite_partner_idx").on(t.partnerId, t.createdAt),
    orgIdx: index("opportunity_partner_invite_org_idx").on(t.organizationId, t.createdAt),
  }),
);

/** BL-ACCESS-REQUEST phase 3a — a partner user's access to one opportunity (drizzle/0202). */
export type OpportunityPartnerMemberStatus = "requested" | "active" | "rejected" | "revoked";

/**
 * BL-ACCESS-REQUEST phase 3a (docs/design/BL-ACCESS-REQUEST.md §7.1) — one
 * row per person per opportunity. `requested` waits for an admin (a teammate
 * asked); `active` is the grant `requirePartnerOpportunity` checks; matched
 * by email so it holds from the invitation to the first sign-in.
 */
export const opportunityPartnerMembers = pgTable(
  "opportunity_partner_member",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    partnerId: uuid("partner_id")
      .notNull()
      .references(() => opportunityPartners.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    name: text("name").notNull().default(""),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    status: text("status").$type<OpportunityPartnerMemberStatus>().notNull().default("requested"),
    requestedByUserId: text("requested_by_user_id").references(() => users.id, { onDelete: "set null" }),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    grantedByUserId: text("granted_by_user_id").references(() => users.id, { onDelete: "set null" }),
    grantedAt: timestamp("granted_at", { withTimezone: true }),
    decidedReason: text("decided_reason").notNull().default(""),
    revokedByUserId: text("revoked_by_user_id").references(() => users.id, { onDelete: "set null" }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("opportunity_partner_member_org_idx").on(t.organizationId, t.opportunityId, t.status),
    emailIdx: index("opportunity_partner_member_email_idx").on(t.organizationId, t.email, t.status),
    liveUq: uniqueIndex("opportunity_partner_member_live_uq")
      .on(t.opportunityId, t.email)
      .where(sql`${t.status} IN ('requested', 'active')`),
  }),
);

// ---------------------------------------------------------------------------
// BL-NAV-LIFECYCLE 4a — the Plan: one plan per opportunity, and its team with
// the RACI and the colour teams (migration 0159).
// ---------------------------------------------------------------------------

/** The nine solicitation roles plus the two a plan adds (BL-NAV-LIFECYCLE 4a, migration 0159). */
export const planRoleEnum = pgEnum("plan_role", [
  "capture_lead",
  "proposal_manager",
  "technical_lead",
  "pricing_lead",
  "compliance_reviewer",
  "color_team_reviewer",
  "subject_matter_expert",
  "contributor",
  "observer",
  "executive_sponsor",
  "contracts",
]);
export type PlanRole = (typeof planRoleEnum.enumValues)[number];

/** A RACI letter per area of the proposal: management, technical, past_performance, pricing, compliance, production. */
export type PlanRaci = Partial<Record<string, "R" | "A" | "C" | "I">>;

/** BL-NAV-LIFECYCLE 4c-1 — the charter: bid strategy, win themes, discriminators, pricing posture, the partner's share, and where the draft came from. The sign-off is on the plan's own columns. */
export type PlanCharter = {
  strategy?: string;
  winThemes?: { title: string; statement: string }[];
  discriminators?: string[];
  pricingPosture?: string;
  partnerShare?: string;
  /** The cited facts the FORGE AI draft rested on, kept so the manager sees what each sentence stood on. */
  sources?: string[];
  draftedAt?: string;
};

export type PlanRisk = { id: string; title: string; likelihood: "low" | "medium" | "high"; impact: "low" | "medium" | "high"; ownerUserId: string | null; mitigation: string };

export const opportunityPlans = pgTable(
  "opportunity_plan",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    /** The solicitation whose assignments seed the team and stay in step with it; null when the opportunity has none. */
    solicitationId: uuid("solicitation_id").references(() => solicitations.id, { onDelete: "set null" }),
    /** When the team was first seeded from the solicitation's assignments. */
    teamSeededAt: timestamp("team_seeded_at", { withTimezone: true }),
    /** BL-NAV-LIFECYCLE 4c-1 — the charter (P-2) and its sign-off; editing a signed charter clears the sign-off. */
    charter: jsonb("charter").$type<PlanCharter>().notNull().default({}),
    charterSignedByUserId: text("charter_signed_by_user_id").references(() => users.id, { onDelete: "set null" }),
    charterSignedAt: timestamp("charter_signed_at", { withTimezone: true }),
    /** The teaming agreement by hand until phase 8: todo | negotiating | signed, with the date and the file. */
    agreementStatus: text("agreement_status").notNull().default("todo"),
    agreementDate: date("agreement_date", { mode: "string" }),
    agreementFileName: text("agreement_file_name").notNull().default(""),
    agreementStorageKey: text("agreement_storage_key").notNull().default(""),
    agreementFileSize: integer("agreement_file_size").notNull().default(0),
    /** The bid budget (P-7): an estimate only, no time logging. */
    budgetHours: integer("budget_hours"),
    budgetDollars: bigint("budget_dollars", { mode: "number" }),
    /** The Q&A and amendment cut-offs; null reads the solicitation's key date. */
    qaCutoffDate: date("qa_cutoff_date", { mode: "string" }),
    amendmentCutoffDate: date("amendment_cutoff_date", { mode: "string" }),
    risks: jsonb("risks").$type<PlanRisk[]>().notNull().default([]),
    /** BL-NAV-LIFECYCLE 4c-2 — the freeze (P-7): when the compliance matrix and the outline were stamped; a change after it is written to the Activity. */
    complianceMatrixFrozenAt: timestamp("compliance_matrix_frozen_at", { withTimezone: true }),
    outlineFrozenAt: timestamp("outline_frozen_at", { withTimezone: true }),
    frozenByUserId: text("frozen_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    oppUq: uniqueIndex("opportunity_plan_opp_uq").on(t.opportunityId),
    orgIdx: index("opportunity_plan_org_idx").on(t.organizationId, t.createdAt),
  }),
);

export const opportunityPlanRoles = pgTable(
  "opportunity_plan_role",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => opportunityPlans.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: planRoleEnum("role").notNull(),
    /** Set only for a colour-team reviewer: which team (pink, red, gold, white_gloves). Null: on the team, colour not yet named. */
    colorTeam: reviewColorEnum("color_team"),
    /** The RACI letter per area of the proposal. */
    raci: jsonb("raci").$type<PlanRaci>().notNull().default({}),
    notes: text("notes").notNull().default(""),
    /** seeded (from the solicitation's assignments) | manual (named on the plan). */
    source: text("source").notNull().default("manual"),
    assignedByUserId: text("assigned_by_user_id").references(() => users.id, { onDelete: "set null" }),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("opportunity_plan_role_org_idx").on(t.organizationId, t.assignedAt),
    oppIdx: index("opportunity_plan_role_opp_idx").on(t.opportunityId),
    userIdx: index("opportunity_plan_role_user_idx").on(t.userId),
    colorUq: uniqueIndex("opportunity_plan_role_color_uq").on(t.planId, t.userId, t.role, t.colorTeam).where(sql`color_team IS NOT NULL`),
    plainUq: uniqueIndex("opportunity_plan_role_plain_uq").on(t.planId, t.userId, t.role).where(sql`color_team IS NULL`),
  }),
);
export type OpportunityPlanRoleRow = typeof opportunityPlanRoles.$inferSelect;

// ---------------------------------------------------------------------------
// BL-NAV-LIFECYCLE 4b-1 — the Plan's milestones and the schedule (migration 0161).
// ---------------------------------------------------------------------------

/** What a milestone marks: the kick-off, the outline frozen, each colour team's round, pricing complete, final production, the submission, or something else. */
export const milestoneKindEnum = pgEnum("milestone_kind", [
  "kick_off",
  "outline_frozen",
  "pink_team",
  "red_team",
  "gold_team",
  "white_gloves",
  "pricing_complete",
  "final_production",
  "submit",
  "other",
]);
export type MilestoneKind = (typeof milestoneKindEnum.enumValues)[number];

export const milestoneStatusEnum = pgEnum("milestone_status", ["planned", "done", "missed"]);
export type MilestoneStatus = (typeof milestoneStatusEnum.enumValues)[number];

export const opportunityMilestones = pgTable(
  "opportunity_milestone",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => opportunityPlans.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    kind: milestoneKindEnum("kind").notNull().default("other"),
    /** The day, as YYYY-MM-DD: a schedule has no hours. */
    date: date("date", { mode: "string" }).notNull(),
    /** Who carries it; a colour-team milestone has no owner by default, its reviewers are on the plan's colour team. */
    ownerUserId: text("owner_user_id").references(() => users.id, { onDelete: "set null" }),
    status: milestoneStatusEnum("status").notNull().default("planned"),
    /** The key date it was counted back from: "response_due", a solicitation key-date type (qa_cutoff, proposal_due, …), or null when set by hand. */
    anchorKey: text("anchor_key"),
    notes: text("notes").notNull().default(""),
    createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgOppDateIdx: index("opportunity_milestone_org_opp_date_idx").on(t.organizationId, t.opportunityId, t.date),
    ownerIdx: index("opportunity_milestone_owner_idx").on(t.ownerUserId),
    dateIdx: index("opportunity_milestone_date_idx").on(t.status, t.date),
  }),
);
export type OpportunityMilestoneRow = typeof opportunityMilestones.$inferSelect;
