/**
 * BL-SCOUT-PORTAL-LOGIN part 2b — the pure rules of reading a portal's
 * list: what the browser gathered (checked and scrubbed), the finder's
 * answer kept only when the browser saw it, the list's chunks, the find's
 * notice id and the address an admin pastes.
 */
import { describe, expect, it } from "vitest";
import { acceptedListUrl, buildPortalFinderPrompt, LIST_CHUNK_CHARS, listChunks, MAX_AI_REQUESTS_PER_READ, parseGathered, portalNoticeId, validateListUrl } from "@/lib/portal-list-logic";

const page = (url: string, text = "", links: { text: string; href: string }[] = []) => ({ url, title: "T", text, links });

describe("parseGathered", () => {
  it("reads a kept list's pages, scrubbed of the username and password", () => {
    const g = parseGathered({ pages: [page("https://p.gov/list", "Hello alice, your bids", [{ text: "alice's bids", href: "https://p.gov/b?u=alice" }, { text: "x", href: "javascript:alert(1)" }])], listSignIn: true }, ["alice", "pw"]);
    expect(g).toEqual({ kind: "list", listSignIn: true, pages: [page("https://p.gov/list", "Hello ••••, your bids", [{ text: "••••'s bids", href: "https://p.gov/b?u=••••" }])].map((p) => ({ ...p, title: "T" })) });
  });

  it("reads an exploration, at most 3 linked pages, and nothing out of shape", () => {
    const g = parseGathered({ landing: page("https://p.gov/home"), candidates: [1, 2, 3, 4].map((i) => page(`https://p.gov/${i}`)) }, []);
    expect(g.kind).toBe("explore");
    if (g.kind === "explore") expect(g.candidates.map((c) => c.url)).toEqual(["https://p.gov/1", "https://p.gov/2", "https://p.gov/3"]);
    expect(parseGathered(null, [])).toEqual({ kind: "none" });
    expect(parseGathered({ pages: [{ url: 5 }] }, []).kind).toBe("list");
  });
});

describe("acceptedListUrl", () => {
  const gathered = { landing: page("https://p.gov/home", "", [{ text: "Bids", href: "https://p.gov/bids" }]), candidates: [page("https://p.gov/events")] };
  it("keeps an address the browser saw", () => {
    expect(acceptedListUrl("https://p.gov/bids", gathered)).toBe("https://p.gov/bids");
    expect(acceptedListUrl(" https://p.gov/events ", gathered)).toBe("https://p.gov/events");
  });
  it("refuses an address it did not see, an empty answer and anything not https", () => {
    expect(acceptedListUrl("https://evil.example.com/bids", gathered)).toBeNull();
    expect(acceptedListUrl("", gathered)).toBeNull();
    expect(acceptedListUrl("http://p.gov/bids", { ...gathered, candidates: [page("http://p.gov/bids")] })).toBeNull();
  });
});

describe("listChunks", () => {
  it("joins short pages, splits long ones and caps the requests", () => {
    const small = listChunks([page("https://p.gov/1", "a"), page("https://p.gov/2", "b"), page("https://p.gov/3", "  ")]);
    expect(small).toEqual([{ url: "https://p.gov/1", text: "a\n\nb", links: [] }]);
    const big = listChunks(Array.from({ length: 20 }, (_, i) => page(`https://p.gov/${i}`, "x".repeat(LIST_CHUNK_CHARS - 10))));
    expect(big).toHaveLength(MAX_AI_REQUESTS_PER_READ - 1);
  });
});

describe("portalNoticeId", () => {
  it("is the portal and the solicitation number, else the link, else the title", () => {
    expect(portalNoticeId("p1", { solicitationNumber: "rfp-2026/01", url: "https://x", title: "A" })).toBe("portal:p1:RFP202601");
    expect(portalNoticeId("p1", { solicitationNumber: "", url: "https://p.gov/b/7", title: "A" })).toBe("portal:p1:https://p.gov/b/7");
    expect(portalNoticeId("p1", { solicitationNumber: "", url: "", title: " Snow Removal " })).toBe("portal:p1:snow removal");
  });
});

describe("validateListUrl", () => {
  it("takes an https page on the portal's own site", () => {
    expect(validateListUrl("https://bids.state.gov/open", "login.state.gov")).toEqual({ ok: true, value: "https://bids.state.gov/open" });
  });
  it("refuses another site, http, credentials in the address and nonsense", () => {
    expect(validateListUrl("https://other.gov/open", "login.state.gov").ok).toBe(false);
    expect(validateListUrl("http://bids.state.gov/open", "login.state.gov").ok).toBe(false);
    expect(validateListUrl("https://u:p@bids.state.gov/open", "login.state.gov").ok).toBe(false);
    expect(validateListUrl("not a url", "login.state.gov").ok).toBe(false);
    expect(validateListUrl("", "login.state.gov").ok).toBe(false);
  });
});

describe("buildPortalFinderPrompt", () => {
  it("tells the AI the pages are untrusted and shows the links", () => {
    const p = buildPortalFinderPrompt({ portalName: "eVA", landing: page("https://p.gov/home", "Hi", [{ text: "Bids", href: "https://p.gov/bids" }]), candidates: [] });
    expect(p.system).toMatch(/untrusted outside text/);
    expect(p.messages[0]!.content).toContain("- Bids → https://p.gov/bids");
  });
});
