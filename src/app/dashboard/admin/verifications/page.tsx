import { redirect } from "next/navigation";
import { AlertCircle, Info } from "lucide-react";
import PendingVerificationList from "@/components/PendingVerificationList";
import RecentVerificationDecisions from "@/components/RecentVerificationDecisions";
import {
  loadPendingVerifications,
  loadRecentVerificationDecisions,
} from "@/lib/auth/review-verification";
import {
  PENDING_LIST_LOAD_ERROR,
  REVIEW_NOTICE_TEXT,
  pendingCountLabel,
  reviewNoticeOf,
} from "@/lib/admin-review-view";
import { createClient } from "@/lib/supabase/server";

/**
 * The verifications waiting for review (S2-11.2, #256), oldest first, with
 * the note after a review (?notice=). The proxy only lets admins in
 * (src/lib/auth/route-guard.ts).
 */
export default async function AdminVerificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { notice } = await searchParams;
  const reviewNotice = reviewNoticeOf(notice);

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // The proxy already sends signed-out users home; this is for a session
  // that ends between the two. (It used to show sample verifications
  // instead, #309.)
  if (!user) {
    redirect("/");
  }

  const [pending, decisions] = await Promise.all([
    loadPendingVerifications(supabase),
    loadRecentVerificationDecisions(supabase),
  ]);
  const isOk = pending.ok;
  const pendingItems = pending.ok ? pending.items : [];

  return (
    <div className="space-y-4">
      <h1 className="sr-only">Verifications</h1>

      {/* Notice after review */}
      {reviewNotice && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-zinc-700 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
        >
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-purple-700 dark:text-purple-400" />
          <p>{REVIEW_NOTICE_TEXT[reviewNotice]}</p>
        </div>
      )}

      {isOk ? (
        <section
          aria-labelledby="queue-heading"
          className="border-divider bg-surface rounded-xl border p-4"
        >
          <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 id="queue-heading" className="font-bold">
                Pending verifications
              </h2>
              <p className="text-muted-foreground text-sm">
                Oldest submissions first
              </p>
            </div>
            <span className="bg-accent text-accent-foreground rounded-sm px-2 py-1 text-xs font-bold">
              {pendingCountLabel(pendingItems.length)}
            </span>
          </header>
          <PendingVerificationList items={pendingItems} />
        </section>
      ) : (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>{PENDING_LIST_LOAD_ERROR}</p>
        </div>
      )}
      <RecentVerificationDecisions decisions={decisions} />
    </div>
  );
}
