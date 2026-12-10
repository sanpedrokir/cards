"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth, useClerk } from "@clerk/nextjs";
import { useState } from "react";

type IconFn = (active: boolean) => React.ReactNode;

const stroke = (active: boolean) => (active ? 2.2 : 1.8);

const homeIcon: IconFn = (active) => (
  <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
    <path
      d="M4 11.5 12 4l8 7.5M6 10v9a1 1 0 0 0 1 1h3.5v-5.5h3V20H17a1 1 0 0 0 1-1v-9"
      stroke="currentColor"
      strokeWidth={stroke(active)}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const vaultIcon: IconFn = (active) => (
  <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
    <path
      d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3ZM4 7.5 12 12l8-4.5M12 12v9"
      stroke="currentColor"
      strokeWidth={stroke(active)}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const sellIcon: IconFn = (active) => (
  <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
    <path
      d="M3.5 12.5V5a1.5 1.5 0 0 1 1.5-1.5h7.5l8 8a1.5 1.5 0 0 1 0 2.1l-6.4 6.4a1.5 1.5 0 0 1-2.1 0l-8.5-7.5Z"
      stroke="currentColor"
      strokeWidth={stroke(active)}
      strokeLinejoin="round"
    />
    <circle cx="8" cy="8" r="1.5" fill="currentColor" />
  </svg>
);

const accountIcon: IconFn = (active) => (
  <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
    <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth={stroke(active)} />
    <path
      d="M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5"
      stroke="currentColor"
      strokeWidth={stroke(active)}
      strokeLinecap="round"
    />
  </svg>
);

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: homeIcon },
  { href: "/cards", label: "My Vault", icon: vaultIcon },
  { href: "/cards/new", label: "Add Product", icon: null },
  { href: "/sales", label: "Sell", icon: sellIcon },
  { href: "/account", label: "Account", icon: accountIcon },
] as const;

export default function Nav() {
  const pathname = usePathname();
  const router = useRouter();
  const { isSignedIn, isLoaded } = useAuth();
  const { signOut } = useClerk();

  // "/cards" is a prefix of "/cards/new", so a plain startsWith() check would
  // light up both "My Vault" and "Add Product" at once. Instead, pick the
  // single most specific (longest) matching href and only mark that one active.
  const matches = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  const activeHref = [...NAV_ITEMS]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) => matches(item.href))?.href;

  // Instant feedback: the tapped tab lights up and a slim bar runs along the
  // top right away, instead of nothing happening until the server answers.
  // "pending" remembers which page it was started from, so it clears itself
  // the moment the pathname changes (no effect needed).
  const [pending, setPending] = useState<{ href: string; from: string } | null>(null);
  const pendingHref = pending && pending.from === pathname ? pending.href : null;
  const isActive = (href: string) => href === (pendingHref ?? activeHref);

  function startNav(href: string) {
    if (href === pathname) return;
    setPending({ href, from: pathname });
    // Safety net so the bar can't spin forever if a navigation never lands.
    setTimeout(() => setPending(null), 8000);
  }

  function handleSignOut() {
    signOut(() => router.push("/sign-in"));
  }

  if (!isLoaded) return null;
  const onAuthPage = pathname.startsWith("/sign-in") || pathname.startsWith("/sign-up");

  if (!isSignedIn) {
    return (
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#050a1d]/90 backdrop-blur">
        <div
          className={`mx-auto flex max-w-4xl items-center px-4 py-3 sm:px-6 ${
            onAuthPage ? "justify-center" : "justify-between"
          }`}
        >
          <Link href="/" className="flex items-center gap-2 text-base font-bold text-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/vaulted-logo.png" alt="" className="h-8 w-8 rounded-lg shadow-sm" />
            <span className="font-bold text-white">Vaulted Intl</span>
          </Link>
          {!onAuthPage && (
            <div className="flex items-center gap-2">
              <Link href="/sign-in" className="px-3 py-1.5 text-sm font-semibold text-slate-200 hover:text-white">
                Sign in
              </Link>
              <Link href="/sign-up" className="btn-primary-sm">
                Start free
              </Link>
            </div>
          )}
        </div>
      </header>
    );
  }

  return (
    <>
      {pendingHref && (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-emerald-300/10">
          <div className="h-full w-1/3 animate-[nav-progress_0.9s_ease-in-out_infinite] will-change-transform bg-gradient-to-r from-emerald-300 to-sky-400" />
        </div>
      )}

      {/* Wide screens: a top bar. Phones use the floating bottom bar only. */}
      <header className="sticky top-0 z-40 hidden border-b border-[#1c2a5c]/70 bg-[#050a1d]/90 backdrop-blur sm:block">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-3">
          <Link href="/" className="flex items-center gap-2 text-base font-bold text-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/vaulted-logo.png" alt="" className="h-8 w-8 rounded-lg shadow-sm" />
            <span className="font-bold text-white">Vaulted Intl</span>
          </Link>
          <nav className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  onClick={() => startNav(item.href)}
                  className={active ? "pill-active" : "pill"}
                >
                  {item.label}
                </Link>
              );
            })}
            <button
              onClick={handleSignOut}
              className="ml-1 rounded-full px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/10"
            >
              Sign out
            </button>
          </nav>
        </div>
      </header>

      <nav className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:hidden">
        <div className="mx-auto flex max-w-md items-center justify-between rounded-[1.75rem] border border-[#25336b]/80 bg-[#0a1230] px-1 shadow-[0_-4px_24px_rgba(0,0,0,0.45)]">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            if (!item.icon) {
              // The big round "+" in the middle: Add Item.
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  onClick={() => startNav(item.href)}
                  aria-label="Add Product"
                  className="flex flex-1 justify-center py-2"
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950 shadow-[0_0_24px_rgba(46,240,138,0.55)] transition-transform active:scale-95">
                    <svg viewBox="0 0 24 24" fill="none" className="h-8 w-8">
                      <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" />
                    </svg>
                  </span>
                </Link>
              );
            }
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                onClick={() => startNav(item.href)}
                className={`flex flex-1 flex-col items-center gap-0.5 pb-1.5 pt-2.5 text-[11px] font-medium transition-colors ${
                  active ? "text-amber-400" : "text-slate-400"
                }`}
              >
                {item.icon(active)}
                {item.label}
                <span
                  className={`mt-0.5 h-[3px] w-7 rounded-full ${
                    active ? "bg-amber-400 shadow-[0_0_8px_rgba(46,240,138,0.8)]" : "bg-transparent"
                  }`}
                />
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
