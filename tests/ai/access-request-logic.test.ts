/**
 * BL-ACCESS-REQUEST phase 2a — the Request access form's checks and the
 * routing decision (docs/design/BL-ACCESS-REQUEST.md §4).
 */
import { describe, expect, it } from "vitest";
import { ACCESS_REQUEST_LIMITS, decideRoute, validateAccessRequest } from "@/lib/access-request-logic";

describe("validateAccessRequest", () => {
  const ok = { email: " Ana@Acme.Example ", name: "Ana Rivera", jobTitle: "  Capture   lead ", note: "Please add me." };

  it("normalises the address and cleans the fields", () => {
    const v = validateAccessRequest(ok);
    expect(v).toEqual({ ok: true, value: { email: "ana@acme.example", emailDomain: "acme.example", name: "Ana Rivera", jobTitle: "Capture lead", note: "Please add me." } });
  });

  it("refuses a malformed, personal or throwaway address from the address alone", () => {
    expect(validateAccessRequest({ ...ok, email: "nope" })).toMatchObject({ ok: false, field: "email" });
    expect(validateAccessRequest({ ...ok, email: "ana@gmail.com" })).toMatchObject({ ok: false, field: "email" });
    expect(validateAccessRequest({ ...ok, email: "ana@mailinator.com" })).toMatchObject({ ok: false, field: "email" });
  });

  it("needs a name and keeps the title and note within their limits", () => {
    expect(validateAccessRequest({ ...ok, name: "" })).toMatchObject({ ok: false, field: "name" });
    expect(validateAccessRequest({ ...ok, jobTitle: "x".repeat(ACCESS_REQUEST_LIMITS.titleMax + 1) })).toMatchObject({ ok: false, field: "jobTitle" });
    expect(validateAccessRequest({ ...ok, note: "x".repeat(ACCESS_REQUEST_LIMITS.noteMax + 1) })).toMatchObject({ ok: false, field: "note" });
    expect(validateAccessRequest({ ...ok, jobTitle: undefined, note: undefined })).toMatchObject({ ok: true, value: { jobTitle: "", note: "" } });
  });
});

describe("decideRoute", () => {
  const base = { owners: ["org-1"], activeMember: false, openRequestExists: false, recentRejectionReason: null };

  it("routes to the one environment that owns the domain", () => {
    expect(decideRoute(base)).toEqual({ kind: "open", organizationId: "org-1" });
  });
  it("closes a domain nobody owns, and holds one two environments claim", () => {
    expect(decideRoute({ ...base, owners: [] })).toEqual({ kind: "unrouted" });
    expect(decideRoute({ ...base, owners: ["org-1", "org-2"] })).toEqual({ kind: "held" });
  });
  it("tells a member they already have access, before anything else", () => {
    expect(decideRoute({ ...base, activeMember: true, openRequestExists: true, recentRejectionReason: "no" })).toEqual({ kind: "already_member", organizationId: "org-1" });
  });
  it("keeps one open request per environment, and closes a repeat of a recent rejection", () => {
    expect(decideRoute({ ...base, openRequestExists: true })).toEqual({ kind: "duplicate", organizationId: "org-1" });
    expect(decideRoute({ ...base, recentRejectionReason: "Not on the team" })).toEqual({ kind: "refused_recent", organizationId: "org-1", reason: "Not on the team" });
  });
});
