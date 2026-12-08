import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requirePageUserId } from "@/lib/auth-helpers";
import { getCardById, getInvestment } from "@/lib/store";
import SellForm from "@/components/SellForm";
import { SALE_CHANNELS } from "@/lib/format";

export default async function SellCardPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ channel?: string }>;
}) {
  const { id } = await params;
  const { channel } = await searchParams;
  const defaultChannel = SALE_CHANNELS.find((c) => c === channel) ?? "";
  const userId = await requirePageUserId();
  const card = await getCardById(userId, id);

  if (!card) notFound();
  if (card.status === "sold") redirect(`/cards/${id}`);

  const investment = card.collectionId
    ? await getInvestment(userId, card.collectionId)
    : null;
  const currency = investment?.currency ?? "SGD";

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <Link href={`/cards/${id}`} className="link-muted">
        ← Back
      </Link>
      <h1 className="page-title">Sell {card.name}</h1>


      <div className="surface p-5">
        <SellForm
          cardId={card.id}
          purchasePrice={card.purchasePrice}
          currency={currency}
          defaultChannel={defaultChannel}
        />
      </div>
    </div>
  );
}
