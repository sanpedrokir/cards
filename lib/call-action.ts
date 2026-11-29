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

// Vercel rejects request bodies over 4.5MB before our code runs (an opaque
// error the page can't recover from); stay safely under it.
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
