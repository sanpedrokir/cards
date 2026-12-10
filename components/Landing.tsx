import Link from "next/link";

// The public home page for signed-out visitors (signed-in users get the
// dashboard at the same address). Static: no database, no login.

const FEATURES = [
  {
    title: "Snap to add",
    text: "Take a photo and the details fill themselves in. Add a product in seconds.",
    icon: "M4 8a2 2 0 0 1 2-2h1.5l1.2-1.8A1 1 0 0 1 9.5 4h5a1 1 0 0 1 .8.4L16.5 6H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Zm8 8a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z",
  },
  {
    title: "Real profit, live",
    text: "Every sale updates your P/L, margin and revenue, after fees, by month or all time.",
    icon: "M4 19h16M6 15l4-4 3 3 5-6",
  },
  {
    title: "Many inventories",
    text: "Keep cards, figures and comics apart, each in its own currency.",
    icon: "M4 7l8-4 8 4-8 4-8-4Zm0 5 8 4 8-4M4 17l8 4 8-4",
  },
  {
    title: "Export anytime",
    text: "Download everything to a spreadsheet with one tap. Your data stays yours.",
    icon: "M12 4v11m0 0-4-4m4 4 4-4M5 20h14",
  },
];

const SHOTS = [
  { src: "/landing/dashboard.webp", alt: "Dashboard with total P/L, revenue and P/L margin" },
  { src: "/landing/vault.webp", alt: "My Vault with sample products" },
  { src: "/landing/performance.webp", alt: "Performance chart" },
  { src: "/landing/product.webp", alt: "Product details" },
];

const FAQ = [
  ["Is it really free?", "Yes. The free plan has 1 inventory and up to 50 products, with no card needed. Upgrade anytime for unlimited."],
  ["Is my data private?", "Yes. Only you can see your products, prices and profit. We never sell your data. You can export or delete it anytime."],
  ["What can I track?", "Trading cards, graded slabs, figures, comics, sneakers, bags: anything you buy and resell."],
  ["Does it work on my phone?", "Yes: on iPhone, Android and any web browser, with the same account everywhere."],
];

function Check() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true">
      <path d="m5 12 4.5 4.5L19 7" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Landing() {
  return (
    <div className="space-y-16 pb-8">
      {/* Hero */}
      <section className="grid items-center gap-10 pt-4 md:grid-cols-[1.1fr_1fr]">
        <div className="text-center md:text-left">
          <p className="inline-block rounded-full border border-emerald-400/40 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            For collectors and resellers
          </p>
          <h1 className="mt-4 text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
            Know your <span className="text-emerald-400">real profit</span> on every collectible you flip.
          </h1>
          <p className="mt-4 text-lg text-slate-300">
            Track what you buy, what you sell and what you made, in one neat vault.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row md:justify-start sm:justify-center">
            <Link href="/sign-up" className="btn-primary px-8 text-base">
              Start free
            </Link>
            <Link href="/demo" className="btn-secondary px-8 text-base">
              Try the demo
            </Link>
          </div>
          <p className="mt-3 text-sm text-slate-400">Free for up to 50 products · No card needed</p>
        </div>
        <div className="mx-auto w-60 sm:w-64">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={SHOTS[0].src}
            alt={SHOTS[0].alt}
            width={540}
            height={1174}
            fetchPriority="high"
            className="w-full rounded-[2rem] border border-[#25336b] shadow-[0_0_60px_rgba(46,240,138,0.18)]"
          />
        </div>
      </section>

      {/* Features */}
      <section>
        <h2 className="text-center text-2xl font-bold text-white sm:text-3xl">Everything a reseller needs</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <div key={f.title} className="surface flex gap-4 p-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-400">
                <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6" aria-hidden="true">
                  <path d={f.icon} stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <div>
                <h3 className="font-bold text-white">{f.title}</h3>
                <p className="mt-1 text-sm text-slate-300">{f.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Screens */}
      <section>
        <h2 className="text-center text-2xl font-bold text-white sm:text-3xl">See it in action</h2>
        <div className="-mx-4 mt-8 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-4 sm:px-0">
          {SHOTS.map((s) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={s.src}
              src={s.src}
              alt={s.alt}
              width={540}
              height={1174}
              loading="lazy"
              className="w-44 shrink-0 snap-center rounded-3xl border border-[#25336b] sm:w-full"
            />
          ))}
        </div>
        <p className="mt-6 text-center">
          <Link href="/demo" className="font-semibold text-emerald-400 underline-offset-4 hover:underline">
            Try the live demo, no sign-up →
          </Link>
        </p>
      </section>

      {/* Plans */}
      <section>
        <h2 className="text-center text-2xl font-bold text-white sm:text-3xl">Simple plans</h2>
        <div className="mx-auto mt-8 grid max-w-2xl gap-4 sm:grid-cols-2">
          <div className="surface p-6">
            <h3 className="text-lg font-bold text-white">Free</h3>
            <ul className="mt-4 space-y-2 text-sm text-slate-300">
              <li className="flex gap-2"><Check />1 inventory</li>
              <li className="flex gap-2"><Check />Up to 50 products</li>
              <li className="flex gap-2"><Check />P/L, margin and charts</li>
              <li className="flex gap-2"><Check />Export to CSV</li>
            </ul>
          </div>
          <div className="rounded-3xl bg-gradient-to-r from-emerald-400/80 via-sky-500/60 to-fuchsia-500/80 p-[1.5px]">
            <div className="h-full rounded-[calc(1.5rem-1.5px)] bg-[#0b1638] p-6">
              <h3 className="text-lg font-bold text-white">Unlimited</h3>
              <ul className="mt-4 space-y-2 text-sm text-slate-300">
                <li className="flex gap-2"><Check />Unlimited inventories</li>
                <li className="flex gap-2"><Check />Unlimited products</li>
                <li className="flex gap-2"><Check />Everything in Free</li>
                <li className="flex gap-2"><Check />Cancel anytime</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-2xl">
        <h2 className="text-center text-2xl font-bold text-white sm:text-3xl">Questions</h2>
        <div className="mt-6 space-y-3">
          {FAQ.map(([q, a]) => (
            <details key={q} className="surface group p-4">
              <summary className="cursor-pointer list-none font-semibold text-white marker:hidden">
                <span className="flex items-center justify-between gap-3">
                  {q}
                  <span className="text-slate-400 transition-transform group-open:rotate-45">+</span>
                </span>
              </summary>
              <p className="mt-2 text-sm text-slate-300">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Final call */}
      <section className="surface p-8 text-center">
        <h2 className="text-2xl font-bold text-white">Start tracking your profit today</h2>
        <p className="mt-2 text-slate-300">Free for up to 50 products. Takes 30 seconds.</p>
        <Link href="/sign-up" className="btn-primary mt-5 inline-flex px-10 text-base">
          Start free
        </Link>
        <p className="mt-6 text-xs text-slate-500">
          <Link href="/privacy" className="hover:text-slate-300">Privacy</Link>
          {" · "}
          <Link href="/support" className="hover:text-slate-300">Support</Link>
        </p>
      </section>
    </div>
  );
}
