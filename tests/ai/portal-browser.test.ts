/**
 * BL-SCOUT-PORTAL-LOGIN part 3a — the portal browser as a Browserless
 * session driven from the server: it is opened with a time to live and
 * without stealth, connected to over DevTools with the API key, always
 * stopped after a sign-in (even one that fails), never left half-open on
 * a timeout, and its errors never carry Browserless's reply.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const steps = vi.hoisted(() => ({ run: vi.fn(), connect: vi.fn(), close: vi.fn() }));

vi.mock("@/lib/portal-browser-script", () => ({ portalSignInSteps: steps.run, portalCodeSteps: steps.run, portalGatherSteps: steps.run }));
vi.mock("playwright-core", () => ({
  chromium: {
    connectOverCDP: (url: string, opts: unknown) => {
      steps.connect(url, opts);
      const page = { id: "page" };
      const context = { pages: () => [page] };
      return Promise.resolve({ contexts: () => [context], close: steps.close.mockResolvedValue(undefined) });
    },
  },
}));

import {
  closePortalBrowser,
  openPortalBrowser,
  runPortalCode,
  runPortalGather,
  PORTAL_BROWSER_DEFAULT_BASE,
  PortalBrowserTimeout,
  PortalBrowserUnavailable,
  runPortalSignIn,
  withToken,
} from "@/lib/portal-browser";

const fetchMock = vi.fn();
const SESSION = { id: "s1", connect: "wss://production-sfo.browserless.io/e/abc/session/connect/s1", stop: "https://production-sfo.browserless.io/session/s1", ttl: 240000 };

function answer(status: number, body: unknown) {
  return Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) });
}

beforeEach(() => {
  vi.stubEnv("BROWSERLESS_API_KEY", "key-123");
  vi.stubEnv("BROWSERLESS_BASE_URL", "");
  vi.stubEnv("BROWSERLESS_PORTAL_BASE_URL", "");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  steps.run.mockReset();
  steps.connect.mockReset();
  steps.close.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("opening and stopping the browser", () => {
  it("opens a session on the v2 cloud with a time to live and no stealth, and adds the key to both addresses", async () => {
    fetchMock.mockReturnValueOnce(answer(200, SESSION));
    const handle = await openPortalBrowser(240_000);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${PORTAL_BROWSER_DEFAULT_BASE}/session?token=key-123`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ ttl: 240_000, stealth: false });
    expect(handle.connect).toBe(`${SESSION.connect}?token=key-123`);
    expect(handle.stop).toBe(`${SESSION.stop}?token=key-123`);
  });

  it("uses a configured address, but not the PDF exports' older one, which has no Session API", async () => {
    vi.stubEnv("BROWSERLESS_BASE_URL", "https://chrome.browserless.io/");
    fetchMock.mockReturnValueOnce(answer(200, SESSION));
    await openPortalBrowser(1000);
    expect(fetchMock.mock.calls[0][0]).toMatch(new RegExp(`^${PORTAL_BROWSER_DEFAULT_BASE}/session`));
    vi.stubEnv("BROWSERLESS_PORTAL_BASE_URL", "https://production-lon.browserless.io/");
    fetchMock.mockReturnValueOnce(answer(200, SESSION));
    await openPortalBrowser(1000);
    expect(fetchMock.mock.calls[1][0]).toMatch(/^https:\/\/production-lon\.browserless\.io\/session\?token=/);
  });

  it("refuses without a key, and never repeats Browserless's reply in its error", async () => {
    vi.stubEnv("BROWSERLESS_API_KEY", "");
    await expect(openPortalBrowser(1000)).rejects.toBeInstanceOf(PortalBrowserUnavailable);
    vi.stubEnv("BROWSERLESS_API_KEY", "key-123");
    fetchMock.mockReturnValueOnce(answer(401, { message: "bad token key-123" }));
    const err = await openPortalBrowser(1000).catch((e) => e);
    expect(err).toBeInstanceOf(PortalBrowserUnavailable);
    expect(err.message).toBe("The browser service answered 401.");
    fetchMock.mockReturnValueOnce(answer(200, { id: "x" }));
    await expect(openPortalBrowser(1000)).rejects.toThrow("could not be read");
    fetchMock.mockRejectedValueOnce(new Error("getaddrinfo key-123"));
    await expect(openPortalBrowser(1000)).rejects.toThrow("The browser service could not be reached.");
  });

  it("stops a session with DELETE and force, and never throws when it can't", async () => {
    fetchMock.mockReturnValueOnce(answer(200, {}));
    await closePortalBrowser({ connect: "wss://x/c?token=key-123", stop: "https://x/session/s1?token=key-123" });
    expect(fetchMock.mock.calls[0][0]).toBe("https://x/session/s1?token=key-123&force=true");
    expect(fetchMock.mock.calls[0][1].method).toBe("DELETE");
    fetchMock.mockRejectedValueOnce(new Error("down"));
    await expect(closePortalBrowser({ connect: "wss://x/c", stop: "https://x/session/s1" })).resolves.toBeUndefined();
  });

  it("keeps a key Browserless already put in an address", () => {
    expect(withToken("https://x/session/s1?token=abc", "key-123")).toBe("https://x/session/s1?token=abc");
  });
});

describe("a sign-in", () => {
  const input = { signInUrl: "https://portal.example.gov/login", username: "u", password: "p", cookies: [], mode: "test" as const };

  it("opens a browser, connects with the key, runs the steps, disconnects and stops the browser", async () => {
    fetchMock.mockReturnValueOnce(answer(200, SESSION)).mockReturnValueOnce(answer(200, {}));
    steps.run.mockResolvedValueOnce({ outcome: "signed_in", message: "" });
    const report = await runPortalSignIn(input);
    expect(report).toEqual({ outcome: "signed_in", message: "" });
    // Long enough to wait for a code and read after it (part 3b); Browserless bills the time used, and it is stopped at once.
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).ttl).toBe(18 * 60_000);
    expect(steps.connect.mock.calls[0][0]).toBe(`${SESSION.connect}?token=key-123`);
    const [, , stepsInput] = steps.run.mock.calls[0];
    expect(stepsInput).toMatchObject({ signInUrl: input.signInUrl, mode: "test", budgetMs: 150_000 });
    expect(steps.close).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[1][1].method).toBe("DELETE");
  });

  it("stops the browser when the steps throw", async () => {
    fetchMock.mockReturnValueOnce(answer(200, SESSION)).mockReturnValueOnce(answer(200, {}));
    steps.run.mockRejectedValueOnce(new Error("boom"));
    await expect(runPortalSignIn(input)).rejects.toThrow("boom");
    expect(steps.close).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[1][1].method).toBe("DELETE");
  });

  it("gives up after 3 minutes as a timeout, and still stops the browser", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fetchMock.mockReturnValueOnce(answer(200, SESSION)).mockReturnValueOnce(answer(200, {}));
    steps.run.mockReturnValueOnce(new Promise(() => {}));
    const result = runPortalSignIn(input).catch((e) => e);
    // The browser library is loaded on first use: wait until the steps run, then let 3 minutes pass.
    await vi.waitFor(() => expect(steps.run).toHaveBeenCalled());
    await vi.advanceTimersByTimeAsync(3 * 60_000 + 10);
    expect(await result).toBeInstanceOf(PortalBrowserTimeout);
    expect(steps.close).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[1][1].method).toBe("DELETE");
  });

  it("keeps the browser open at the code page when the portal asks for a code it can be typed into (part 3b)", async () => {
    fetchMock.mockReturnValueOnce(answer(200, SESSION));
    steps.run.mockResolvedValueOnce({ outcome: "code_asked", message: "", codeBox: true });
    const report = await runPortalSignIn(input);
    expect(report.keptBrowser).toEqual({ connect: `${SESSION.connect}?token=key-123`, stop: `${SESSION.stop}?token=key-123` });
    // Disconnected, not stopped.
    expect(steps.close).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("stops the browser when the code can't be typed anywhere", async () => {
    fetchMock.mockReturnValueOnce(answer(200, SESSION)).mockReturnValueOnce(answer(200, {}));
    steps.run.mockResolvedValueOnce({ outcome: "code_asked", message: "", codeBox: false });
    const report = await runPortalSignIn(input);
    expect(report.keptBrowser).toBeUndefined();
    expect(fetchMock.mock.calls[1][1].method).toBe("DELETE");
  });
});

describe("a code and the read after it (part 3b)", () => {
  const handle = { connect: "wss://x/c?token=key-123", stop: "https://x/session/s1?token=key-123" };

  it("types the code in the kept browser and leaves it open for the caller", async () => {
    steps.run.mockResolvedValueOnce({ outcome: "signed_in", message: "" });
    expect(await runPortalCode(handle, "123456")).toEqual({ outcome: "signed_in", message: "" });
    expect(steps.connect.mock.calls[0][0]).toBe(handle.connect);
    expect(steps.run.mock.calls[0][2]).toEqual({ code: "123456", budgetMs: 75_000 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("gathers in the kept browser and leaves stopping it to the caller", async () => {
    steps.run.mockResolvedValueOnce({ pages: [] });
    expect(await runPortalGather(handle, { listUrl: null, maxPages: 20 })).toEqual({ pages: [] });
    expect(steps.run.mock.calls[0][2]).toEqual({ listUrl: null, maxPages: 20, budgetMs: 150_000 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
