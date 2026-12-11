"use client";

import { useState, useTransition } from "react";
import { useUser } from "@clerk/nextjs";
import { setNicknameAction } from "@/lib/actions";

// Account page: set or change the nickname used in the dashboard greeting.
export default function NicknameEditor({ initial }: { initial: string }) {
  const { user } = useUser();
  const [saved, setSaved] = useState(initial);
  const [value, setValue] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function save(e: React.FormEvent) {
    e.preventDefault();
    submit(value);
  }

  function submit(next: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await setNicknameAction(next);
      if (result.error) return setMessage(result.error);
      setSaved(result.nickname ?? "");
      setValue(result.nickname ?? "");
      setEditing(false);
      setMessage(result.nickname ? "Nickname saved." : "Nickname removed.");
      // The dashboard reads the nickname from the signed-in user; refresh it.
      await user?.reload().catch(() => {});
    });
  }

  if (!editing) {
    return (
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-slate-400">Nickname</p>
          <p className="truncate font-semibold text-white">{saved || <span className="font-normal text-slate-500">Not set</span>}</p>
          {message && <p className="text-xs text-emerald-400">{message}</p>}
        </div>
        <button
          type="button"
          onClick={() => {
            setMessage(null);
            setEditing(true);
          }}
          className="btn-secondary shrink-0 px-4 py-1.5 text-sm"
        >
          {saved ? "Edit" : "Add"}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="space-y-2">
      <label htmlFor="nickname" className="text-xs text-slate-400">
        Nickname (shown as &quot;Good Evening, {value.trim() || "Ironboy"}!&quot;)
      </label>
      <input
        id="nickname"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={30}
        autoFocus
        autoComplete="nickname"
        placeholder="e.g. Ironboy"
        className="input-field mt-0"
      />
      {message && <p className="text-xs text-rose-400">{message}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={isPending} className="btn-primary-sm">
          {isPending ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          onClick={() => {
            setValue(saved);
            setMessage(null);
            setEditing(false);
          }}
          className="pill"
        >
          Cancel
        </button>
        {saved && (
          <button
            type="button"
            disabled={isPending}
            onClick={() => submit("")}
            className="ml-auto text-sm font-medium text-rose-400 underline-offset-2 hover:underline"
          >
            Remove nickname
          </button>
        )}
      </div>
    </form>
  );
}
