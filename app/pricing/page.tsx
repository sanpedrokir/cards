import Link from "next/link";
import { requireSignedInUserId } from "@/lib/auth-helpers";
import { FREE_ITEM_LIMIT, FREE_COLLECTION_LIMIT, hasActiveSubscription } from "@/lib/store";
import { startCheckout } from "@/lib/actions";

export default async function PricingPage() {
  const userId = await requireSignedInUserId();
  const subscribed =
    userId === process.env.ADMIN_USER_ID || (await hasActiveSubscription(userId));

  return (
    <div className="mx-auto max-w-md">
      <div className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/vaulted-logo.png"
          alt="Vaulted Intl"
          className="mx-auto h-20 w-20 rounded-2xl shadow-lg shadow-amber-500/25"
        />
        <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
          {subscribed ? "You're subscribed" : "Subscribe to Vaulted Intl"}
        </h1>
        {!subscribed && (
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            $1.99/month, cancel anytime.
          </p>
        )}
      </div>

      <div className="surface mt-6 p-5">
        <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
          <li>Track purchases, sales and profit for your products</li>
          {subscribed ? (
            <>
              <li>Unlimited products</li>
              <li>Unlimited inventories</li>
            </>
          ) : (
            <>
              <li>Free plan: {FREE_COLLECTION_LIMIT} inventory and up to {FREE_ITEM_LIMIT} products</li>
              <li>Subscribe for unlimited products and inventories</li>
            </>
          )}
        </ul>

        {subscribed ? (
          <Link href="/" className="btn-primary mt-5 w-full">
            Go to Dashboard
          </Link>
        ) : (
          <form action={startCheckout} className="mt-5">
            <button type="submit" className="btn-primary w-full">
              Subscribe — $1.99/month
            </button>
          </form>
        )}
      </div>

      {!subscribed && (
        <p className="mt-4 text-center text-xs text-slate-400 dark:text-slate-500">
          Payments are processed securely by Stripe.
        </p>
      )}
    </div>
  );
}
