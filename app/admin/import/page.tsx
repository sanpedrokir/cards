import Link from "next/link";
import { clerkClient } from "@clerk/nextjs/server";
import { requireAdminUserId } from "@/lib/auth-helpers";
import { listImportBatches } from "@/lib/store";
import { adminUndoImportFormAction } from "@/lib/actions";
import AdminImport from "@/components/AdminImport";
import ConfirmSubmitButton from "@/components/ConfirmSubmitButton";

export default async function AdminImportPage() {
  await requireAdminUserId();
  const batches = await listImportBatches();

  const emailById = new Map<string, string>();
  const ids = [...new Set(batches.map((b) => b.userId))];
  if (ids.length) {
    const clerk = await clerkClient();
    const { data } = await clerk.users.getUserList({ userId: ids, limit: ids.length });
    for (const u of data) {
      emailById.set(u.id, u.primaryEmailAddress?.emailAddress ?? u.emailAddresses[0]?.emailAddress ?? u.id);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title">Import products</h1>
        <Link href="/admin" className="link-muted">
          ← Admin
        </Link>
      </div>
      <p className="text-sm text-slate-400">
        Upload an Excel (.xlsx) or CSV file of a user&apos;s products. Columns are matched by their header
        names; Product Name and Cost are required.{" "}
        <a href="/import-template.csv" download className="font-semibold text-emerald-400 hover:underline">
          Download the template
        </a>
        .
      </p>

      <AdminImport />

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-white">Recent imports</h2>
        {batches.length === 0 ? (
          <p className="text-sm text-slate-400">None yet.</p>
        ) : (
          batches.map((b) => (
            <div key={b.batchId} className="surface flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <div className="min-w-0">
                <p className="truncate font-semibold text-white">{emailById.get(b.userId) ?? b.userId}</p>
                <p className="text-slate-400">
                  {b.count} products → {b.collectionName} ·{" "}
                  {new Date(b.importedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                </p>
              </div>
              <form action={adminUndoImportFormAction.bind(null, b.batchId)}>
                <ConfirmSubmitButton
                  triggerLabel="Remove this import"
                  triggerClassName="text-sm font-medium text-rose-400 underline-offset-2 hover:underline"
                  title="Remove this import?"
                  message={`This deletes the ${b.count} products added by this import from ${emailById.get(b.userId) ?? "this user"}'s "${b.collectionName}" inventory, including any sales or changes made to them since. This cannot be undone.`}
                  confirmLabel="Remove products"
                  danger
                />
              </form>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
