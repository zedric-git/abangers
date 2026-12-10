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
    <div className="grid min-w-0 gap-4">
      <h1 className="sr-only">Verifications</h1>

      {/* Notice after review */}
      {reviewNotice && (
        <div
          role="status"
          className="border-divider-strong bg-surface flex items-start gap-2 rounded-sm border px-[13px] py-[11px] text-[0.84rem]"
        >
          <Info
            className="text-accent-foreground mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          <p>{REVIEW_NOTICE_TEXT[reviewNotice]}</p>
        </div>
      )}

      {isOk ? (
        <section
          aria-labelledby="queue-heading"
          className="border-divider bg-surface overflow-hidden rounded-sm border"
        >
          <header className="border-divider-strong flex min-h-14 items-center justify-between gap-2.5 border-b px-[15px] py-2.5">
            <div>
              <h2
                id="queue-heading"
                className="text-[1.06rem] leading-tight font-bold tracking-[-0.012em]"
              >
                Pending verifications
              </h2>
              <p className="text-muted-foreground mt-1 text-[0.77rem]">
                Oldest submissions first
              </p>
            </div>
            <span
              className={`shrink-0 text-[0.79rem] font-[670] tabular-nums ${
                pendingItems.length ? "text-warn" : "text-muted-foreground"
              }`}
            >
              {pendingCountLabel(pendingItems.length)}
            </span>
          </header>
          <PendingVerificationList items={pendingItems} />
        </section>
      ) : (
        <div
          role="alert"
          className="border-divider-strong bg-error-bg text-error-text flex items-start gap-2.5 rounded-sm border px-4 py-3.5 text-sm"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{PENDING_LIST_LOAD_ERROR}</p>
        </div>
      )}
      <RecentVerificationDecisions decisions={decisions} />
    </div>
  );
}
