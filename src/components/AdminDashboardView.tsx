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
        className="surface-depth border-divider bg-surface overflow-hidden rounded-sm border"
      >
        <header className="border-divider-strong flex min-h-14 items-center justify-between gap-2.5 border-b px-[15px] py-2.5">
          <div>
            <h2
              id="pending-heading"
              className="text-[1.06rem] leading-tight font-bold tracking-[-0.012em]"
            >
              Pending verifications
            </h2>
            <p className="text-muted-foreground mt-1 text-[0.77rem]">
              Oldest submissions first
            </p>
          </div>
          {pending && (
            <span
              className={`shrink-0 text-[0.79rem] font-[670] tabular-nums ${
                pending.length ? "text-warn" : "text-muted-foreground"
              }`}
            >
              {pendingCountLabel(pending.length)}
            </span>
          )}
        </header>
        {pending === null ? (
          <p role="alert" className="text-error-text px-[15px] py-4 text-sm">
            {PENDING_LIST_LOAD_ERROR}
          </p>
        ) : (
          <>
            <PendingVerificationList items={shownPending} />
            <footer className="border-divider flex flex-wrap items-center justify-between gap-2 border-t px-[15px] py-2.5 text-[0.74rem]">
              <span className="text-muted-foreground tabular-nums">
                Showing {shownPending.length} of {pending.length} pending
              </span>
              <Link
                href={ADMIN_VERIFICATIONS_PATH}
                className="text-accent-foreground inline-flex items-center gap-[5px] text-[0.79rem] font-bold hover:underline"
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
        className="surface-depth border-divider bg-surface overflow-hidden rounded-sm border"
      >
        <header className="border-divider-strong flex min-h-14 items-center justify-between gap-2.5 border-b px-[15px] py-2.5">
          <div>
            <h2
              id="marketplace-totals"
              className="text-[1.06rem] leading-tight font-bold tracking-[-0.012em]"
            >
              Marketplace totals
            </h2>
            <p className="text-muted-foreground mt-1 text-[0.77rem]">
              Live accounts and published listings
            </p>
          </div>
        </header>
        <dl className="divide-divider divide-y px-[15px]">
          {overviewStats(overview).map((stat) => (
            <div
              key={stat.key}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 py-2.5 text-[0.8rem] sm:grid-cols-[minmax(11rem,0.6fr)_3.5rem_1fr]"
            >
              <dt className="font-semibold">{stat.label}</dt>
              <dd className="font-bold tabular-nums">{stat.value}</dd>
              <dd className="text-muted-foreground col-span-2 text-[0.74rem] sm:col-span-1">
                {stat.detail}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
