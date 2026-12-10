"use client";

import { useState, useTransition } from "react";
import { shareCollectionAction, stopSharingCollectionAction } from "@/lib/actions";

// "Share my collection": a public link showing this inventory's in-stock
// photos and names (never prices). Copy or share it, or turn it off.
export default function ShareCollectionPanel({
  collectionId,
  collectionName,
  initialToken,
}: {
  collectionId: string;
  collectionName: string;
  initialToken?: string;
}) {
  const [token, setToken] = useState(initialToken ?? null);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const url = token ? `https://vaultedintl.com/s/${token}` : null;

  function create() {
    setMessage(null);
    startTransition(async () => {
      const result = await shareCollectionAction(collectionId);
      if (result.token) setToken(result.token);
      else setMessage(result.error ?? "Couldn't create the link. Please try again.");
    });
  }

  function stop() {
    setMessage(null);
    startTransition(async () => {
      await stopSharingCollectionAction(collectionId);
      setToken(null);
      setMessage("Sharing turned off. The old link no longer works.");
    });
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copied.");
    } catch {
      setMessage("Couldn't copy. Press and hold the link to copy it.");
    }
  }

  async function share() {
    if (!url) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: collectionName, text: `See my ${collectionName} collection`, url });
      } catch {
        // Closing the share sheet is fine.
      }
    } else {
      await copy();
    }
  }

  if (!token) {
    return (
      <div className="border-t border-white/10 pt-3">
        <button type="button" onClick={create} disabled={isPending} className="link-muted text-sm">
          {isPending ? "Creating link…" : "🔗 Share this inventory"}
        </button>
        {message && <p className="mt-1 text-xs text-slate-400">{message}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-2 border-t border-white/10 pt-3">
      <p className="text-xs text-slate-400">
        Anyone with this link can see the photos and names of products in stock. Prices, costs and
        sales stay private.
      </p>
      <input
        readOnly
        value={url ?? ""}
        onFocus={(e) => e.currentTarget.select()}
        className="w-full rounded-lg border border-[#25336b] bg-[#081028] px-3 py-2 text-sm text-slate-200"
        aria-label="Share link"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={share} className="btn-primary-sm">
          Share link
        </button>
        <button type="button" onClick={copy} className="pill">
          Copy
        </button>
        <button
          type="button"
          onClick={stop}
          disabled={isPending}
          className="ml-auto text-sm font-medium text-rose-400 underline-offset-2 hover:underline"
        >
          Stop sharing
        </button>
      </div>
      {message && <p className="text-xs text-slate-400">{message}</p>}
    </div>
  );
}
