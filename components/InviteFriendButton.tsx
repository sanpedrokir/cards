"use client";

import { useState } from "react";

// Shares the app link through the phone's share sheet (or copies it).
export default function InviteFriendButton() {
  const [note, setNote] = useState<string | null>(null);
  const url = "https://vaultedintl.com";
  const text = "I track my collectibles' purchases, sales and profit with Vaulted Intl. Try it free:";

  async function invite() {
    setNote(null);
    if (navigator.share) {
      try {
        await navigator.share({ title: "Vaulted Intl", text, url });
      } catch {
        // Closing the share sheet is fine.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setNote("Invite message copied. Paste it to a friend.");
    } catch {
      setNote(`Share this link: ${url}`);
    }
  }

  return (
    <>
      <button type="button" onClick={invite} className="btn-secondary w-full">
        Invite a friend
      </button>
      {note && <p className="text-center text-xs text-slate-400">{note}</p>}
    </>
  );
}
