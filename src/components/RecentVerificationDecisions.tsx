import type { RecentVerificationDecisions as Decisions } from "@/lib/auth/review-verification";
import { formatSubmittedAt } from "@/lib/admin-review-view";

export default function RecentVerificationDecisions({
  decisions,
}: {
  decisions: Decisions;
}) {
  return (
    <section
      aria-labelledby="recent-decisions"
      className="border-divider bg-surface rounded-xl border"
    >
      <header className="border-divider border-b px-4 py-3">
        <h2 id="recent-decisions" className="text-base font-bold">
          Recent decisions
        </h2>
      </header>
      {decisions === null ? (
        <p role="alert" className="text-muted-foreground p-4 text-sm">
          Could not load recent decisions. Refresh to try again.
        </p>
      ) : decisions.length === 0 ? (
        <p className="text-muted-foreground p-4 text-sm">
          No verifications have been reviewed yet.
        </p>
      ) : (
        <div className="workspace-table">
          <table
            className="w-full"
            aria-labelledby="recent-decisions"
            role="table"
          >
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">
                  Landlord
                </th>
                <th scope="col" role="columnheader">
                  Decision
                </th>
                <th scope="col" role="columnheader">
                  Reviewed (PHT)
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {decisions.map(({ id, status, reviewedAt, landlordName }) => (
                <tr role="row" key={id}>
                  <td role="cell" className="font-semibold wrap-anywhere">
                    {landlordName ?? "Landlord"}
                  </td>
                  <td role="cell" data-label="Decision">
                    <span
                      className={
                        status === "approved"
                          ? "rounded-sm bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
                          : "rounded-sm bg-rose-100 px-2 py-1 text-xs font-semibold text-rose-900 dark:bg-rose-950 dark:text-rose-200"
                      }
                    >
                      {status === "approved" ? "Approved" : "Rejected"}
                    </span>
                  </td>
                  <td
                    role="cell"
                    data-label="Reviewed"
                    className="text-muted-foreground tabular-nums"
                  >
                    <time dateTime={reviewedAt}>
                      {formatSubmittedAt(reviewedAt)}
                    </time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
