"use server";

import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { companies, type CompanyRelationship } from "@/db/schema";
import { requireAuth, requireCurrentOrg } from "@/lib/auth-helpers";
import { recordAudit } from "@/lib/audit-log";
import {
  fetchSamGovByUei,
  searchSamGovEntities,
  type SamEntitySearchResult,
} from "@/lib/samgov";
import { resolveSamCredential } from "@/lib/samgov-key";
import { importCompanyFromSam } from "@/lib/company-import";
import { log } from "@/lib/log";

export type CompanyInput = {
  name: string;
  uei?: string;
  cageCode?: string;
  dunsNumber?: string;
  website?: string;
  email?: string;
  phone?: string;
  contactName?: string;
  contactTitle?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
  primaryNaics?: string;
  naicsList?: string[];
  relationship: CompanyRelationship;
  notes?: string;
};

async function ownsCompany(id: string, organizationId: string) {
  const [row] = await db
    .select({ id: companies.id })
    .from(companies)
    .where(
      and(eq(companies.id, id), eq(companies.organizationId, organizationId)),
    )
    .limit(1);
  return !!row;
}

function toRow(input: CompanyInput) {
  return {
    name: input.name.trim(),
    uei: input.uei?.trim().toUpperCase() ?? "",
    cageCode: input.cageCode?.trim().toUpperCase() ?? "",
    dunsNumber: input.dunsNumber?.trim() ?? "",
    website: input.website?.trim() ?? "",
    email: input.email?.trim().toLowerCase() ?? "",
    phone: input.phone?.trim() ?? "",
    contactName: input.contactName?.trim() ?? "",
    contactTitle: input.contactTitle?.trim() ?? "",
    addressLine1: input.addressLine1?.trim() ?? "",
    addressLine2: input.addressLine2?.trim() ?? "",
    city: input.city?.trim() ?? "",
    state: input.state?.trim() ?? "",
    zip: input.zip?.trim() ?? "",
    country: input.country?.trim() || "USA",
    primaryNaics: input.primaryNaics?.trim() ?? "",
    naicsList: input.naicsList ?? [],
    relationship: input.relationship,
    notes: input.notes?.trim() ?? "",
  };
}

export async function createCompanyAction(
  input: CompanyInput,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (!input.name.trim()) return { ok: false, error: "Name is required." };

  try {
    const [row] = await db
      .insert(companies)
      .values({
        ...toRow(input),
        organizationId,
        createdByUserId: actor.id,
      })
      .returning({ id: companies.id });
    if (!row) return { ok: false, error: "Could not create company." };
    await recordAudit({
      organizationId,
      actor: { userId: actor.id, email: actor.email },
      action: "company.create",
      resourceType: "company",
      resourceId: row.id,
      metadata: { name: input.name, relationship: input.relationship },
    });
    revalidatePath("/companies");
    return { ok: true, id: row.id };
  } catch (err) {
    log.error("[createCompanyAction]", "error", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Create failed.",
    };
  }
}

export async function updateCompanyAction(
  id: string,
  input: CompanyInput,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (!(await ownsCompany(id, organizationId))) {
    return { ok: false, error: "Company not found." };
  }
  try {
    await db
      .update(companies)
      .set({ ...toRow(input), updatedAt: new Date() })
      .where(and(eq(companies.id, id), eq(companies.organizationId, organizationId)));
    await recordAudit({
      organizationId,
      actor: { userId: actor.id, email: actor.email },
      action: "company.update",
      resourceType: "company",
      resourceId: id,
      metadata: { name: input.name },
    });
    revalidatePath("/companies");
    revalidatePath(`/companies/${id}`);
    return { ok: true };
  } catch (err) {
    log.error("[updateCompanyAction]", "error", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Update failed.",
    };
  }
}

export async function deleteCompanyAction(
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (!(await ownsCompany(id, organizationId))) {
    return { ok: false, error: "Company not found." };
  }
  await db
    .delete(companies)
    .where(and(eq(companies.id, id), eq(companies.organizationId, organizationId)));
  await recordAudit({
    organizationId,
    actor: { userId: actor.id, email: actor.email },
    action: "company.delete",
    resourceType: "company",
    resourceId: id,
  });
  revalidatePath("/companies");
  return { ok: true };
}

export async function refreshCompanyFromSamGovAction(
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  if (!(await ownsCompany(id, organizationId))) {
    return { ok: false, error: "Company not found." };
  }
  const [row] = await db
    .select({ uei: companies.uei })
    .from(companies)
    .where(and(eq(companies.id, id), eq(companies.organizationId, organizationId)))
    .limit(1);
  if (!row || !row.uei) {
    return { ok: false, error: "Company has no UEI to sync." };
  }

  const sam = await resolveSamCredential(organizationId);
  if (!sam.ok) return { ok: false, error: sam.failure.error };
  const result = await fetchSamGovByUei(sam.cred, row.uei);
  if (!result.ok) return { ok: false, error: result.error };
  const p = result.profile;

  try {
    await db
      .update(companies)
      .set({
        name: p.name || undefined,
        website: p.website,
        cageCode: p.cageCode,
        dunsNumber: p.dunsNumber,
        addressLine1: p.address.line1,
        addressLine2: p.address.line2,
        city: p.address.city,
        state: p.address.state,
        zip: p.address.zip,
        country: p.address.country,
        contactName: p.contactName,
        contactTitle: p.contactTitle,
        phone: p.phone,
        email: p.email,
        primaryNaics: p.primaryNaics,
        naicsList: p.naicsList,
        sbaCertifications: p.sbaDescriptions,
        registrationStatus: p.registrationStatus,
        registrationExpirationDate: p.registrationExpirationDate
          ? new Date(p.registrationExpirationDate)
          : null,
        syncSource: "samgov",
        lastSyncedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(companies.organizationId, organizationId), eq(companies.id, id)));
    await recordAudit({
      organizationId,
      actor: { userId: actor.id, email: actor.email },
      action: "company.refresh_samgov",
      resourceType: "company",
      resourceId: id,
    });
    revalidatePath(`/companies/${id}`);
    revalidatePath("/companies");
    return { ok: true };
  } catch (err) {
    log.error("[refreshCompanyFromSamGovAction]", "error", { error: err });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "SAM.gov sync failed.",
    };
  }
}

export type ImportableSamEntity = SamEntitySearchResult & {
  alreadyImported: boolean;
};

/** BL-STAB-15 part 5a — what "Search SAM.gov" answers (`POST /api/companies/sam-search`). */
export type SamCompanySearchResult =
  | { ok: true; entities: ImportableSamEntity[]; totalRecords: number }
  | { ok: false; error: string };

export async function searchSamGovCompaniesAction(input: {
  name?: string;
  uei?: string;
  cage?: string;
  naics?: string;
  state?: string;
}): Promise<SamCompanySearchResult> {
  await requireAuth();
  const { organizationId } = await requireCurrentOrg();

  const sam = await resolveSamCredential(organizationId);
  if (!sam.ok) return { ok: false, error: sam.failure.error };
  const res = await searchSamGovEntities(sam.cred, {
    legalBusinessName: input.name,
    uei: input.uei,
    cage: input.cage,
    naics: input.naics,
    state: input.state,
  });
  if (!res.ok) return { ok: false, error: res.error };

  const ueis = res.entities.map((e) => e.ueiSAM).filter(Boolean);
  const existing =
    ueis.length === 0
      ? []
      : await db
          .select({ uei: companies.uei })
          .from(companies)
          .where(
            and(
              eq(companies.organizationId, organizationId),
              inArray(companies.uei, ueis),
            ),
          );
  const existingSet = new Set(existing.map((r) => r.uei));

  return {
    ok: true,
    entities: res.entities.map((e) => ({
      ...e,
      alreadyImported: existingSet.has(e.ueiSAM),
    })),
    totalRecords: res.totalRecords,
  };
}

export async function importSamGovCompanyAction(
  uei: string,
  relationship: CompanyRelationship,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const actor = await requireAuth();
  const { organizationId } = await requireCurrentOrg();
  const res = await importCompanyFromSam({ organizationId, actor: { userId: actor.id, email: actor.email }, uei, relationship });
  if (!res.ok) return res;
  if (res.created) revalidatePath("/companies");
  return { ok: true, id: res.id };
}

export async function listCompaniesSorted() {
  void asc;
  void desc;
}
