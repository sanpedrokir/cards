import { requireSignedInUserId } from "@/lib/auth-helpers";
import Link from "next/link";
import DeleteAccountForm from "@/components/DeleteAccountForm";

export const metadata = {
  title: "Delete account — Vaulted Intl",
};

export default async function DeleteAccountPage() {
  // Not requirePageUserId: must stay reachable without a subscription.
  await requireSignedInUserId();

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <Link href="/account" className="text-sm text-slate-400 hover:text-white">
        ← Back to Account
      </Link>
      <section className="surface space-y-3 p-5">
        <h1 className="text-base font-semibold text-slate-900 dark:text-white">
          Delete account
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Permanently delete your account and all of your data: inventories,
          products, photos, budgets and sales. Any subscription is cancelled
          immediately. This cannot be undone.
        </p>
        <DeleteAccountForm />
      </section>
    </div>
  );
}
