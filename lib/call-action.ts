// Server actions called from a phone can fail at the transport level, not
// inside the action: e.g. the Clerk session token (60s lifetime) expired while
// the camera / photo picker had the app in the background, so the middleware
// answers 401 before the action runs. The client then throws, and with no
// try/catch that takes down the whole page ("Something went wrong").
//
// `withFreshSession` refreshes the session cookie first, and retries once
// with a forced refresh if the call still fails. Next.js control-flow errors
// (redirect / notFound) are always rethrown so navigation keeps working.

import * as Sentry from "@sentry/nextjs";
import { unstable_isUnrecognizedActionError } from "next/navigation";
import type { CardScanResult } from "./actions";

type GetToken = (opts?: { skipCache?: boolean }) => Promise<string | null>;

export function isNextControlFlowError(err: unknown): boolean {
  const digest = (err as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && digest.startsWith("NEXT_");
}

// The page was loaded from an older deployment: server action IDs change on
// every build, so this page's actions no longer exist on the server. Retrying
// can't help -- only a reload (which fetches the new build) can.
export function isStaleDeploymentError(err: unknown): boolean {
  return unstable_isUnrecognizedActionError(err);
}

// Records an unexpected action failure (with what it was doing) so the real
// cause shows up in Sentry instead of only a generic message on the phone.
export function reportActionError(err: unknown, action: string): void {
  Sentry.captureException(err, { tags: { action } });
}

export async function withFreshSession<T>(
  getToken: GetToken,
  call: () => Promise<T>,
  { retry = true }: { retry?: boolean } = {}
): Promise<T> {
  // Non-idempotent calls (e.g. saving a card) must not run twice: a failure
  // after the server already committed would create a duplicate. For those,
  // force a fresh token up front and make exactly one attempt.
  if (!retry) {
    await getToken({ skipCache: true }).catch(() => null);
    return call();
  }
  try {
    // Returns the cached token if still valid, otherwise fetches a new one
    // and writes it to the __session cookie the server action will carry.
    await getToken().catch(() => null);
    return await call();
  } catch (err) {
    if (isNextControlFlowError(err) || isStaleDeploymentError(err)) throw err;
    await getToken({ skipCache: true }).catch(() => null);
    return await call();
  }
}

// Scans the card photo via /api/scan, authenticating with a freshly minted
// token in the Authorization header (never a possibly-stale cookie). Retries
// once with a force-refreshed token on 401. Never throws: failures come back
// as `{ error, code }`, where `code` (HTTP status, or "net" when the request
// never completed) is shown to the user so a screenshot says what went wrong.
export async function scanCardPhoto(
  getToken: GetToken,
  file: File,
  kind: string = "card"
): Promise<CardScanResult & { code?: string }> {
  async function attempt(skipCache: boolean): Promise<Response> {
    const token = await getToken(skipCache ? { skipCache: true } : undefined).catch(() => null);
    const body = new FormData();
    body.set("image", file);
    body.set("kind", kind);
    return fetch("/api/scan", {
      method: "POST",
      body,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  }

  let res: Response;
  try {
    res = await attempt(false);
    if (res.status === 401) res = await attempt(true);
  } catch (err) {
    reportActionError(err, "scan:network");
    return {
      error: "Couldn't reach Vaulted Intl -- check your connection and try again.",
      code: "net",
    };
  }

  if (!res.ok) {
    const code = String(res.status);
    reportActionError(new Error(`scan failed with HTTP ${code}`), "scan:http");
    const message =
      res.status === 401
        ? "Your session expired. Please reload the page and try again."
        : res.status === 413
          ? "That photo is too large to upload. Please pick a smaller one."
          : "Couldn't scan the photo. Please try again, or enter the details manually.";
    return { error: message, code };
  }

  try {
    return (await res.json()) as CardScanResult;
  } catch (err) {
    reportActionError(err, "scan:parse");
    return { error: "Couldn't scan the photo. Please try again.", code: "parse" };
  }
}

// Vercel rejects request bodies over 4.5MB before our code runs (an opaque
// error the page can't recover from); stay safely under it.
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
