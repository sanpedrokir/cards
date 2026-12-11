"use client";

import { useEffect, useRef, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { setNicknameAction } from "@/lib/actions";

const clean = (v: string) => v.replace(/\s+/g, " ").trim();

// Account page: the nickname used in the dashboard greeting. Type to set it,
// clear it to remove it; it saves itself shortly after typing stops.
export default function NicknameEditor({ initial }: { initial: string }) {
  const { user } = useUser();
  const [value, setValue] = useState(initial);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const saved = useRef(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function save(next: string) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const wanted = clean(next);
    if (wanted === saved.current) return;
    setStatus("saving");
    setError(null);
    try {
      const result = await setNicknameAction(wanted);
      if (result.error) {
        setStatus("error");
        setError(result.error);
        return;
      }
      saved.current = result.nickname ?? "";
      setStatus("saved");
      // The dashboard greeting reads the nickname from the signed-in user.
      await user?.reload().catch(() => {});
    } catch {
      setStatus("error");
      setError("Couldn't save. Check your connection.");
    }
  }

  // Save a moment after the last keystroke.
  useEffect(() => {
    if (clean(value) === saved.current) return;
    timer.current = setTimeout(() => void save(value), 800);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="nickname" className="text-xs text-slate-400">
          Nickname
        </label>
        <span aria-live="polite" className="text-xs">
          {status === "saving" && <span className="text-slate-400">Saving…</span>}
          {status === "saved" && <span className="text-emerald-400">Saved</span>}
          {status === "error" && <span className="text-rose-400">{error}</span>}
        </span>
      </div>
      <input
        id="nickname"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          if (status !== "saving") setStatus("idle");
        }}
        onBlur={() => void save(value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        maxLength={30}
        autoComplete="nickname"
        enterKeyHint="done"
        placeholder="Add a nickname, e.g. Ironboy"
        className="input-field mt-0"
      />
    </div>
  );
}
