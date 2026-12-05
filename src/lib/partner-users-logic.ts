/**
 * BL-ACCESS-REQUEST phase 3a — the partner-user allowance, pure. Like web
 * searches, a limit of 0 means none are included (never unlimited); a
 * super admin raises it per customer.
 */
export type PartnerAllowance = { used: number; limit: number };

export function partnerAllowanceState(a: PartnerAllowance): "none" | "full" | "room" {
  if (!a.limit || a.limit <= 0) return "none";
  return a.used >= a.limit ? "full" : "room";
}

export function partnerAllowanceMessage(a: PartnerAllowance): string {
  const state = partnerAllowanceState(a);
  if (state === "none") return "Your plan includes no partner users. A ForgeAXI super admin can add an allowance for your company.";
  if (state === "full") return `All ${a.limit} partner users on your plan are in use. Remove one, or ask a ForgeAXI super admin to raise the allowance.`;
  return `${a.used} of ${a.limit} partner users in use.`;
}
