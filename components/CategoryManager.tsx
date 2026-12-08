"use client";

import { useActionState, useState, useTransition } from "react";
import {
  createCategoryAction,
  deleteCategoryAction,
  renameCategoryAction,
} from "@/lib/actions";
import { initialFormState } from "@/lib/form-state";
import SubmitButton from "./SubmitButton";

export interface CategorySummary {
  id: string;
  name: string;
  itemCount: number;
}

function NewCategoryForm() {
  const [state, formAction] = useActionState(createCategoryAction, initialFormState);

  return (
    <form action={formAction} className="surface space-y-2 p-3">
      <label htmlFor="new-category-name" className="label-field">
        New category
      </label>
      <div className="flex items-center gap-2">
        <input
          id="new-category-name"
          name="name"
          type="text"
          required
          maxLength={30}
          placeholder="e.g. Handbags, Sneakers, Watches"
          className="input-field mt-0 py-2"
        />
        <SubmitButton small>Add</SubmitButton>
      </div>
      {state?.error && <p className="notice-error">{state.error}</p>}
    </form>
  );
}

function CategoryRow({ category }: { category: CategorySummary }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, startDeleting] = useTransition();

  async function handleRename(formData: FormData) {
    const result = await renameCategoryAction(initialFormState, formData);
    if (result.error) {
      setError(result.error);
    } else {
      setError(null);
      setEditing(false);
    }
  }

  return (
    <div className="surface space-y-2 p-3">
      {editing ? (
        <form action={handleRename} className="flex items-center gap-2">
          <input type="hidden" name="categoryId" value={category.id} />
          <input
            name="name"
            type="text"
            required
            maxLength={30}
            defaultValue={category.name}
            aria-label="Category name"
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setEditing(false);
                setError(null);
              }
            }}
            className="input-field mt-0 py-1.5"
          />
          <SubmitButton small>Save</SubmitButton>
          <button
            type="button"
            onClick={() => {
              setEditing(false);
              setError(null);
            }}
            className="link-muted"
          >
            Cancel
          </button>
        </form>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-900 dark:text-white">
              {category.name}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {category.itemCount} {category.itemCount === 1 ? "item" : "items"}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-4 text-sm">
            <button type="button" onClick={() => setEditing(true)} className="link-muted">
              Rename
            </button>
            {category.itemCount === 0 && (
              <button
                type="button"
                disabled={isDeleting}
                onClick={() =>
                  startDeleting(async () => {
                    const result = await deleteCategoryAction(category.id);
                    setError(result.error ?? null);
                  })
                }
                className="font-medium text-rose-600 underline-offset-2 hover:underline dark:text-rose-400"
              >
                {isDeleting ? "Deleting…" : "Delete"}
              </button>
            )}
          </div>
        </div>
      )}
      {error && <p className="notice-error">{error}</p>}
    </div>
  );
}

export default function CategoryManager({ categories }: { categories: CategorySummary[] }) {
  return (
    <section id="categories" className="scroll-mt-20 space-y-3">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Categories</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Your own list of what you collect. Pick one each time you add an item. A
          category can be deleted once nothing is in it.
        </p>
      </div>
      <NewCategoryForm />
      {categories.map((c) => (
        <CategoryRow key={c.id} category={c} />
      ))}
    </section>
  );
}
