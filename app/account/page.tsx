import { currentUser } from "@clerk/nextjs/server";
import { requireSignedInUserId } from "@/lib/auth-helpers";
import Link from "next/link";
import SignOutButton from "@/components/SignOutButton";
import InviteFriendButton from "@/components/InviteFriendButton";
import NicknameEditor from "@/components/NicknameEditor";

export const metadata = {
  title: "Account — Vaulted Intl",
};

export default async function AccountPage() {
  // Not requirePageUserId: this page must stay reachable without a
  // subscription so anyone can delete their account.
  await requireSignedInUserId();
  const user = await currentUser();
  const email = user?.primaryEmailAddress?.emailAddress ?? user?.emailAddresses[0]?.emailAddress;

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div>
        <h1 className="page-title">Account</h1>
        {email && (
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{email}</p>
        )}
      </div>

      <section className="surface p-5">
        <NicknameEditor
          initial={typeof user?.publicMetadata?.nickname === "string" ? user.publicMetadata.nickname : ""}
        />
      </section>

      <section className="surface space-y-3 p-5">
        <Link href="/collections" className="btn-secondary w-full">
          Manage inventories
        </Link>
        <Link href="/pricing" className="btn-secondary w-full">
          Plan &amp; subscription
        </Link>
        <InviteFriendButton />
        <a href="mailto:vaultedsup@gmail.com" className="btn-secondary w-full">
          Contact support
        </a>
        <SignOutButton />
      </section>

      {/* Kept low-key on purpose; the full warning lives on its own page. */}
      <p className="pt-6 text-center">
        <Link href="/account/delete" className="text-xs text-slate-500 underline-offset-2 hover:text-slate-300 hover:underline">
          Delete account
        </Link>
      </p>
    </div>
  );
}
