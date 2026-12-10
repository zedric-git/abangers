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
      className="border-divider bg-surface overflow-hidden rounded-sm border"
    >
      <header className="border-divider-strong flex min-h-14 items-center justify-between gap-2.5 border-b px-[15px] py-2.5">
        <div>
          <h2
            id="recent-decisions"
            className="text-[1.06rem] leading-tight font-bold tracking-[-0.012em]"
          >
            Recent decisions
          </h2>
          <p className="text-muted-foreground mt-1 text-[0.77rem]">
            Latest landlord verification outcomes
          </p>
        </div>
      </header>
      {decisions === null ? (
        <p role="alert" className="text-error-text px-[15px] py-4 text-sm">
          Could not load recent decisions. Refresh to try again.
        </p>
      ) : decisions.length === 0 ? (
        <p className="text-muted-foreground px-[15px] py-4 text-sm">
          No verifications have been reviewed yet.
        </p>
      ) : (
        <table
          className="admin-table admin-decision-table"
          aria-labelledby="recent-decisions"
          role="table"
        >
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">
                Landlord
              </th>
              <th scope="col" role="columnheader" className="w-[110px]">
                Decision
              </th>
              <th
                scope="col"
                role="columnheader"
                className="w-[176px] text-right"
              >
                Reviewed (PHT)
              </th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {decisions.map(({ id, status, reviewedAt, landlordName }) => (
              <tr role="row" key={id}>
                <th
                  scope="row"
                  role="rowheader"
                  className="text-left font-normal wrap-anywhere"
                >
                  <strong>{landlordName ?? "Landlord"}</strong>
                </th>
                <td role="cell">
                  <span
                    className={
                      status === "approved"
                        ? "text-good text-[0.79rem] font-[670]"
                        : "text-error-text text-[0.79rem] font-[670]"
                    }
                  >
                    {status === "approved" ? "Approved" : "Rejected"}
                  </span>
                </td>
                <td
                  role="cell"
                  className="admin-decision-time text-muted-foreground text-right whitespace-nowrap tabular-nums"
                >
                  <time dateTime={reviewedAt}>
                    {formatSubmittedAt(reviewedAt)}
                  </time>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
