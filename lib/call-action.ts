// Server actions called from a phone can fail at the transport level, not
// inside the action: e.g. the Clerk session token (60s lifetime) expired while
// the camera / photo picker had the app in the background, so the middleware
// answers 401 before the action runs. The client then throws, and with no
// try/catch that takes down the whole page ("Something went wrong").
//
// `withFreshSession` refreshes the session cookie first, and retries once
// with a forced refresh if the call still fails. Next.js control-flow errors
// (redirect / notFound) are always rethrown so navigation keeps working.

type GetToken = (opts?: { skipCache?: boolean }) => Promise<string | null>;

export function isNextControlFlowError(err: unknown): boolean {
  const digest = (err as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && digest.startsWith("NEXT_");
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
    if (isNextControlFlowError(err)) throw err;
    await getToken({ skipCache: true }).catch(() => null);
    return await call();
  }
}

// Vercel rejects request bodies over 4.5MB before our code runs (an opaque
// error the page can't recover from); stay safely under it.
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
