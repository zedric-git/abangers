import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import PendingVerificationList from "@/components/PendingVerificationList";
import RecentVerificationDecisions from "@/components/RecentVerificationDecisions";
import type {
  PendingVerification,
  RecentVerificationDecisions as Decisions,
} from "@/lib/auth/review-verification";
import {
  ADMIN_VERIFICATIONS_PATH,
  PENDING_LIST_LOAD_ERROR,
  pendingCountLabel,
} from "@/lib/admin-review-view";
import {
  HOME_PENDING_LIMIT,
  overviewStats,
  type AdminOverview,
} from "@/lib/admin-overview";

export default function AdminDashboardView({
  overview,
  pending,
  decisions,
}: {
  overview: AdminOverview;
  pending: PendingVerification[] | null;
  decisions: Decisions;
}) {
  const shownPending = pending?.slice(0, HOME_PENDING_LIMIT) ?? [];

  return (
    <div className="grid min-w-0 gap-4">
      <h1 className="sr-only">Admin dashboard</h1>
      <section
        aria-labelledby="pending-heading"
        className="border-divider bg-surface rounded-xl border p-3.5 sm:p-4"
      >
        <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 id="pending-heading" className="text-base font-bold">
              Pending verifications
            </h2>
            <p className="text-muted-foreground text-sm">
              Oldest submissions first
            </p>
          </div>
          {pending && (
            <span className="bg-accent text-accent-foreground rounded-sm px-2 py-1 text-xs font-bold tabular-nums">
              {pendingCountLabel(pending.length)}
            </span>
          )}
        </header>
        {pending === null ? (
          <p role="alert" className="text-muted-foreground text-sm">
            {PENDING_LIST_LOAD_ERROR}
          </p>
        ) : (
          <>
            <PendingVerificationList items={shownPending} />
            <footer className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground tabular-nums">
                Showing {shownPending.length} of {pending.length} pending
              </span>
              <Link
                href={ADMIN_VERIFICATIONS_PATH}
                className="text-accent-foreground inline-flex items-center gap-1 font-semibold hover:underline"
              >
                View all verifications{" "}
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Link>
            </footer>
          </>
        )}
      </section>
      <RecentVerificationDecisions decisions={decisions} />
      <section
        aria-labelledby="marketplace-totals"
        className="border-divider bg-surface rounded-xl border px-4 py-3"
      >
        <h2 id="marketplace-totals" className="mb-2 text-base font-bold">
          Marketplace totals
        </h2>
        <dl className="divide-divider divide-y">
          {overviewStats(overview).map((stat) => (
            <div
              key={stat.key}
              className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-2 text-sm sm:grid-cols-[minmax(11rem,0.6fr)_3rem_1fr]"
            >
              <dt className="font-semibold">{stat.label}</dt>
              <dd className="font-bold tabular-nums">{stat.value}</dd>
              <dd className="text-muted-foreground col-span-2 text-xs sm:col-span-1">
                {stat.detail}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
