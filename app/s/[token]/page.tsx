import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSharedCollection } from "@/lib/store";

// Public "Share my collection" page: in-stock photos and names only.

type Props = { params: Promise<{ token: string }> };

const TOKEN_RE = /^[A-Za-z0-9_-]{8,64}$/;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const shared = TOKEN_RE.test(token) ? await getSharedCollection(token) : null;
  return {
    title: shared ? `${shared.name} · Vaulted Intl` : "Vaulted Intl",
    description: "A collection shared with Vaulted Intl.",
    // Personal collections stay out of search engines.
    robots: { index: false, follow: false },
  };
}

export default async function SharedCollectionPage({ params }: Props) {
  const { token } = await params;
  if (!TOKEN_RE.test(token)) notFound();
  const shared = await getSharedCollection(token);
  if (!shared) notFound();

  const count = shared.products.length;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-center gap-3">
        {shared.iconUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shared.iconUrl} alt="" className="h-14 w-14 rounded-full object-cover" />
        ) : (
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-violet-600 text-2xl font-bold text-white">
            {shared.name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold text-white">{shared.name}</h1>
          <p className="text-sm text-slate-400">
            {count.toLocaleString()} {count === 1 ? "product" : "products"} in the collection
          </p>
        </div>
      </div>

      {count === 0 ? (
        <p className="surface-dashed p-8 text-center">Nothing to show here yet.</p>
      ) : (
        <div className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-4 sm:gap-x-3 md:grid-cols-5">
          {shared.products.map((p, i) => (
            <div key={i} className="min-w-0">
              <div className="surface-raised p-2">
                {p.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={p.photoUrl}
                    alt={p.name}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[3/4] w-full rounded-md object-contain"
                  />
                ) : (
                  <div className="aspect-[3/4] w-full rounded-md bg-white/5" />
                )}
              </div>
              <p className="mt-1.5 line-clamp-2 px-0.5 text-[13px] font-bold leading-tight text-white">
                {p.name}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="surface mt-8 p-5 text-center">
        <p className="text-sm text-slate-300">
          Made with <span className="font-semibold text-white">Vaulted Intl</span>: track purchases,
          sales and profit for your collectibles.
        </p>
        <Link href="/sign-up" className="btn-primary mt-3 inline-flex px-6">
          Start free
        </Link>
      </div>
    </div>
  );
}
