"use client";

import { useRouter } from "next/navigation";
import { useClerk } from "@clerk/nextjs";

export default function SignOutButton() {
  const { signOut } = useClerk();
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => signOut(() => router.push("/sign-in"))}
      className="btn-secondary w-full"
    >
      Sign out
    </button>
  );
}
