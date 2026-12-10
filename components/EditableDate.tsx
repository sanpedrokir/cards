"use client";

import { useActionState, useOptimistic, useRef, useState } from "react";
import { formatDate, todayIso } from "@/lib/format";
import { initialFormState, type FormState } from "@/lib/form-state";
import { updateCardDateAction } from "@/lib/actions";

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5">
      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// A date on the product page with a pencil to set or fix it ("—" when blank).
export default function EditableDate({
  cardId,
  field,
  date,
  ariaLabel,
}: {
  cardId: string;
  field: "purchase" | "sale";
  date: string;
  ariaLabel: string;
}) {
  const [editing, setEditing] = useState(false);
  const [shown, setShown] = useOptimistic(date);
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction] = useActionState(async (prev: FormState, formData: FormData): Promise<FormState> => {
    setShown(String(formData.get("date")));
    setEditing(false);
    const result = await updateCardDateAction(prev, formData);
    if (result?.error) setEditing(true);
    return result;
  }, initialFormState);

  if (editing) {
    return (
      <form ref={formRef} action={formAction} className="inline-flex flex-wrap items-center justify-end gap-1">
        <input type="hidden" name="cardId" value={cardId} />
        <input type="hidden" name="field" value={field} />
        <input
          name="date"
          type="date"
          defaultValue={date}
          max={todayIso()}
          autoFocus
          onChange={(e) => {
            if (e.target.value && e.target.value !== date) formRef.current?.requestSubmit();
          }}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setEditing(false);
          }}
          className="rounded-lg border border-[#25336b] bg-[#081028] px-2 py-1 text-sm"
        />
        {state?.error && <p className="w-full text-right text-xs text-rose-400">{state.error}</p>}
      </form>
    );
  }

  return (
    <span className="inline-flex items-center gap-1">
      {shown ? formatDate(shown) : <span className="text-slate-400">—</span>}
      <button type="button" onClick={() => setEditing(true)} aria-label={ariaLabel} className="btn-ghost-icon p-0.5">
        <PencilIcon />
      </button>
    </span>
  );
}
