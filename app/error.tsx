"use client";

import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { useEffect } from "react";

// Catches errors inside pages so the nav stays usable and the user can retry,
// instead of falling through to global-error (a dead-end blank screen).
export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-lg space-y-4 py-10 text-center">
      <h1 className="page-title">Something went wrong</h1>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Please try again. If it keeps happening, reload the page.
      </p>
      <div className="flex justify-center gap-3">
        <button type="button" onClick={() => retry()} className="btn-primary">
          Try again
        </button>
        <Link href="/" className="btn-chip">
          Home
        </Link>
      </div>
    </div>
  );
}
