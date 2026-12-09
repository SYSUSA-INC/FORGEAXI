/**
 * BL-STAB-15 part 2c — a button whose answer is shown in place asks for
 * it with a plain request to a route handler, not a server action:
 * Next.js holds a click on a link while a server action runs, and a
 * fetch does not. Every such route answers `{ ok: true, … }` or
 * `{ ok: false, error }`; this turns a refused sign-in, a crash or a
 * dropped connection into the same `{ ok: false, error }` the button
 * already shows.
 */
export type PlainFailure = { ok: false; error: string };

/** What `requestAnswer` says when the route was not reached or did not answer; a screen may say more. */
export const UNREACHED = "It could not be reached just now. Try again.";
const FAILED = UNREACHED;

export async function requestAnswer<T extends { ok: boolean }>(
  url: string,
  body?: unknown,
): Promise<T | PlainFailure> {
  try {
    const res = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      cache: "no-store",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as (T & { error?: unknown }) | null;
    if (data && typeof data.ok === "boolean") return data;
    return { ok: false, error: res.status === 401 ? "Sign in to continue." : FAILED };
  } catch {
    return { ok: false, error: FAILED };
  }
}
