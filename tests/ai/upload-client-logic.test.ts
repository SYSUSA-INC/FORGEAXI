/**
 * BL-STAB-2 — how the browser reacts to a failed upload straight to
 * storage, and how progress reads. Pure.
 */
import { describe, expect, it } from "vitest";
import { classifyPutFailure, describeUploadFailure, formatBytes, nextBackoffMs, progressSnapshot, PUT_GRACE_MS, putTimeoutMs } from "@/lib/upload-client-logic";

const later = new Date(Date.now() + 10 * 60_000).toISOString();

describe("classifyPutFailure", () => {
  it("tells a blocked request, an expired link, a bad signature, too large and a busy store apart", () => {
    const now = Date.now();
    expect(classifyPutFailure({ status: 0, bodyText: "", expiresAt: later, now })).toBe("network_or_cors");
    expect(classifyPutFailure({ status: 403, bodyText: "<Code>AccessDenied</Code><Message>Request has expired</Message>", expiresAt: later, now })).toBe("renew");
    expect(classifyPutFailure({ status: 403, bodyText: "SignatureDoesNotMatch", expiresAt: new Date(now + 10_000).toISOString(), now })).toBe("renew");
    expect(classifyPutFailure({ status: 403, bodyText: "SignatureDoesNotMatch", expiresAt: later, now })).toBe("fatal_signature");
    expect(classifyPutFailure({ status: 413, bodyText: "", expiresAt: later, now })).toBe("fatal_too_large");
    for (const status of [500, 503, 429, 408]) expect(classifyPutFailure({ status, bodyText: "", expiresAt: later, now })).toBe("retry");
  });

  it("every outcome has a message a person can act on", () => {
    expect(describeUploadFailure("network_or_cors")).toMatch(/Operations → Background jobs → File storage/);
    for (const code of ["renew", "retry", "fatal_signature", "fatal_too_large", "cancelled", "other"]) expect(describeUploadFailure(code).length).toBeGreaterThan(10);
  });
});

describe("BL-STAB-2d — a PUT never outlives its link plus the grace", () => {
  it("counts from when the link was issued on the clock that has run longer, and stays under the sweep's 15 minutes", () => {
    const issuedAt = { mono: 1_000, wall: 1_700_000_000_000 };
    // A 900 s link, asked 100 s after it was issued: 800 s of link plus the grace.
    expect(putTimeoutMs(issuedAt, 900, { mono: 101_000, wall: issuedAt.wall + 100_000 })).toBe(800_000 + PUT_GRACE_MS);
    // The computer slept 600 s (the monotonic clock stopped): the wall clock counts it.
    expect(putTimeoutMs(issuedAt, 900, { mono: 101_000, wall: issuedAt.wall + 700_000 })).toBe(200_000 + PUT_GRACE_MS);
    // The wall clock was set back 600 s: the monotonic clock counts the real time.
    expect(putTimeoutMs(issuedAt, 900, { mono: 101_000, wall: issuedAt.wall - 500_000 })).toBe(800_000 + PUT_GRACE_MS);
    expect(PUT_GRACE_MS).toBeLessThan(15 * 60_000);
    // Long past: still a positive timeout, so the browser fails it at once rather than never.
    expect(putTimeoutMs(issuedAt, 900, { mono: 10 * 3_600_000, wall: issuedAt.wall + 10 * 3_600_000 })).toBe(1_000);
    expect(describeUploadFailure("too_slow")).toMatch(/too slow to finish while its link was valid/);
  });
});

describe("backoff and progress", () => {
  it("backs off 1 s, 4 s, 10 s, then stops", () => {
    expect([1, 2, 3, 4, 0].map(nextBackoffMs)).toEqual([1_000, 4_000, 10_000, null, null]);
  });

  it("smooths the speed and estimates the time left", () => {
    const a = progressSnapshot(null, 0, 10_000_000, 0);
    expect(a.bytesPerSec).toBeNull();
    const b = progressSnapshot(a, 1_000_000, 10_000_000, 1_000);
    expect(b.bytesPerSec).toBe(1_000_000);
    expect(b.etaSec).toBe(9);
    const c = progressSnapshot(b, 1_500_000, 10_000_000, 2_000);
    expect(c.bytesPerSec).toBe(850_000);
    expect(c.etaSec).toBe(Math.ceil(8_500_000 / 850_000));
  });

  it("formats sizes as people read them", () => {
    expect([512, 12_400, 12_400_000, 1_250_000_000].map(formatBytes)).toEqual(["512 B", "12.4 KB", "12.4 MB", "1.25 GB"]);
  });
});
