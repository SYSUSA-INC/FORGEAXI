import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { companies, opportunities, opportunityPartnerMembers, opportunityPartners, organizations } from "@/db/schema";

/**
 * BL-ACCESS-REQUEST phase 3b (docs/design/BL-ACCESS-REQUEST.md §7.2) —
 * what one opportunity's page in the Partner workspace reads beyond the
 * capability matrix and the shared files: the opportunity's title, agency,
 * solicitation number and due date (never its value, stage or win
 * probability), and the partner company's own people on it. Callers pass
 * the grant from `requirePartnerOpportunity`; every statement is scoped by
 * organization, opportunity and that grant's partner.
 */

export type PartnerOpportunityHeader = {
  title: string;
  agency: string;
  solicitationNumber: string;
  responseDueDate: string | null;
  companyName: string;
  organizationName: string;
};

export async function loadPartnerOpportunity(i: { organizationId: string; opportunityId: string; partnerId: string }): Promise<PartnerOpportunityHeader | null> {
  const { organizationId, opportunityId, partnerId } = i;
  const [row] = await db
    .select({
      title: opportunities.title,
      agency: opportunities.agency,
      solicitationNumber: opportunities.solicitationNumber,
      responseDueDate: opportunities.responseDueDate,
      companyName: companies.name,
      organizationName: organizations.name,
    })
    .from(opportunityPartners)
    .innerJoin(opportunities, and(eq(opportunities.id, opportunityPartners.opportunityId), eq(opportunities.organizationId, organizationId)))
    .innerJoin(
      companies,
      and(eq(companies.id, opportunityPartners.companyId), eq(companies.organizationId, opportunityPartners.organizationId)),
    )
    .innerJoin(organizations, eq(organizations.id, organizationId))
    .where(and(eq(opportunityPartners.id, partnerId), eq(opportunityPartners.organizationId, organizationId), eq(opportunityPartners.opportunityId, opportunityId)))
    .limit(1);
  if (!row) return null;
  return { ...row, responseDueDate: row.responseDueDate ? row.responseDueDate.toISOString() : null };
}

export type PartnerPerson = { name: string; email: string; since: string | null };

/** The partner company's active partner users on this opportunity: their own people, never another partner's. */
export async function listPartnerPeople(i: { organizationId: string; opportunityId: string; partnerId: string }): Promise<PartnerPerson[]> {
  const rows = await db
    .select({ name: opportunityPartnerMembers.name, email: opportunityPartnerMembers.email, grantedAt: opportunityPartnerMembers.grantedAt })
    .from(opportunityPartnerMembers)
    .where(
      and(
        eq(opportunityPartnerMembers.organizationId, i.organizationId),
        eq(opportunityPartnerMembers.opportunityId, i.opportunityId),
        eq(opportunityPartnerMembers.partnerId, i.partnerId),
        eq(opportunityPartnerMembers.status, "active"),
      ),
    )
    .orderBy(asc(opportunityPartnerMembers.name), asc(opportunityPartnerMembers.email));
  return rows.map((r) => ({ name: r.name, email: r.email, since: r.grantedAt ? r.grantedAt.toISOString() : null }));
}

/** Who hears that a partner user submitted answers: the admin who granted them, else whoever asked for them. */
export async function partnerGrantNotifyUser(i: { organizationId: string; grantId: string }): Promise<string | null> {
  const [row] = await db
    .select({ granted: opportunityPartnerMembers.grantedByUserId, requested: opportunityPartnerMembers.requestedByUserId })
    .from(opportunityPartnerMembers)
    .where(and(eq(opportunityPartnerMembers.id, i.grantId), eq(opportunityPartnerMembers.organizationId, i.organizationId)))
    .limit(1);
  return row?.granted ?? row?.requested ?? null;
}
