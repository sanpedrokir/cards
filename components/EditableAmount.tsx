"use client";

import { useRef, useState, useActionState } from "react";
import { useRouter } from "next/navigation";
import { formatMoney } from "@/lib/format";
import { initialFormState } from "@/lib/form-state";
import type { FormState } from "@/lib/form-state";

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5">
      <path
        d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function EditableAmount({
  action,
  hiddenFields,
  amount,
  currency,
  ariaLabel,
  min = "0",
  align = "end",
}: {
  action: (prevState: FormState, formData: FormData) => Promise<FormState>;
  hiddenFields: Record<string, string>;
  amount: number;
  currency: string;
  ariaLabel: string;
  min?: string;
  // Which side the edit box and its messages line up on.
  align?: "start" | "end";
}) {
  const [editing, setEditing] = useState(false);
  const router = useRouter();
  // Close the edit box once the save succeeds; keep it open to show an error.
  const [state, formAction, isSaving] = useActionState(
    async (prev: FormState, formData: FormData): Promise<FormState> => {
      const result = await action(prev, formData);
      if (!result?.error) {
        setEditing(false);
        router.refresh();
      }
      return result;
    },
    initialFormState
  );
  const formRef = useRef<HTMLFormElement>(null);

  function handleBlur(e: React.FocusEvent<HTMLInputElement>) {
    const value = Number(e.target.value);
    if (e.target.value === "" || Number.isNaN(value) || value < 0 || value === amount) {
      setEditing(false);
      return;
    }
    formRef.current?.requestSubmit();
  }

  if (editing) {
    return (
      <form ref={formRef} action={formAction} noValidate className={`inline-flex flex-wrap items-center gap-1 ${align === "start" ? "justify-start" : "justify-end"}`}>
        {Object.entries(hiddenFields).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <input
          name="amount"
          type="number"
          step="0.01"
          min={min}
          required
          defaultValue={amount}
          autoFocus
          disabled={isSaving}
          onBlur={handleBlur}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setEditing(false);
          }}
          className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-right text-sm focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 disabled:opacity-60 dark:border-[#25336b] dark:bg-[#081028]"
        />
        {isSaving && (
          <span className="text-xs text-slate-400 dark:text-slate-500">Saving…</span>
        )}
        {state?.error && (
          <p className={`w-full text-xs text-rose-600 dark:text-rose-400 ${align === "start" ? "text-left" : "text-right"}`}>
            {state.error}
          </p>
        )}
      </form>
    );
  }

  return (
    <span className="inline-flex items-center gap-1">
      {formatMoney(amount, currency)}
      <button
        type="button"
        onClick={() => setEditing(true)}
        aria-label={ariaLabel}
        className="btn-ghost-icon p-0.5"
      >
        <PencilIcon />
      </button>
    </span>
  );
}
