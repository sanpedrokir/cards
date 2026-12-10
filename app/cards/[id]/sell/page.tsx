import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requirePageUserId } from "@/lib/auth-helpers";
import { getCardWithCurrency } from "@/lib/store";
import SellForm from "@/components/SellForm";

export default async function SellCardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const userId = await requirePageUserId();
  const found = await getCardWithCurrency(userId, id);
  if (!found) notFound();
  const { card, currency } = found;
  if (card.status === "sold") redirect(`/cards/${id}`);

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
        />
      </div>
    </div>
  );
}
