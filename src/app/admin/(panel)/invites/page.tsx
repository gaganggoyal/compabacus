import { desc } from "drizzle-orm";
import Link from "next/link";
import { Suspense } from "react";
import { CreateInviteForm, InviteToggle } from "@/components/admin/invite-forms";
import { CopyButton } from "@/components/copy-button";
import { Badge, PageLoading } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { inviteLink } from "@/lib/invites";
import { requestNow } from "@/lib/now";

const day = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

export default function AdminInvitesPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Invites />
    </Suspense>
  );
}

async function Invites() {
  await requireAdmin();
  const now = await requestNow();
  const invites = await db.select().from(schema.invites).orderBy(desc(schema.invites.createdAt));
  const used = invites.reduce((a, i) => a + i.used, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Free registration links</h1>
        <p className="mt-1 text-sm text-ink/55">
          {invites.length} links · {used} free registrations. A child registered through a link pays nothing and can book a slot straight away. They are
          ranked like everyone else.
        </p>
      </div>
      <CreateInviteForm />
      {invites.length > 0 && (
        <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-ink/8">
          <table className="w-full text-sm">
            <thead className="bg-ink/[0.03] text-left text-xs uppercase tracking-wider text-ink/50">
              <tr>
                <th className="px-4 py-3">For</th>
                <th className="px-4 py-3">Link</th>
                <th className="px-4 py-3">Used</th>
                <th className="px-4 py-3">Expires</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/5">
              {invites.map((i) => {
                const expired = !!i.expiresAt && i.expiresAt.getTime() <= now;
                const full = i.used >= i.maxUses;
                const status = i.disabled ? "Off" : expired ? "Expired" : full ? "Used up" : "Active";
                return (
                  <tr key={i.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{i.label}</p>
                      <p className="text-xs text-ink/50">Created {day.format(i.createdAt)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <code className="font-mono text-xs">{i.code}</code>
                        <CopyButton value={inviteLink(i.code)} label="Copy link" />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {i.used > 0 ? (
                        <Link href={`/admin/registrations?invite=${i.id}`} className="font-semibold text-indigo-700 hover:underline">
                          {i.used} / {i.maxUses}
                        </Link>
                      ) : (
                        `0 / ${i.maxUses}`
                      )}
                    </td>
                    <td className="px-4 py-3">{i.expiresAt ? day.format(i.expiresAt) : "Never"}</td>
                    <td className="px-4 py-3">
                      <Badge tone={status === "Active" ? "emerald" : "slate"}>{status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <InviteToggle id={i.id} disabled={i.disabled} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
