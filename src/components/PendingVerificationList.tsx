import Link from "next/link";
import { ChevronRight, Inbox, UserRound } from "lucide-react";
import type { PendingVerification } from "@/lib/auth/review-verification";
import {
  PENDING_LIST_EMPTY,
  formatSubmittedAt,
  idTypeLabel,
  reviewPagePath,
} from "@/lib/admin-review-view";

export default function PendingVerificationList({
  items,
}: {
  items: PendingVerification[];
}) {
  if (!items.length) {
    return (
      <div className="border-divider-strong bg-surface rounded-xl border border-dashed px-5 py-9 text-center">
        <Inbox
          aria-hidden="true"
          className="text-accent-foreground mx-auto size-6"
        />
        <p className="mt-2 text-base font-bold">{PENDING_LIST_EMPTY.title}</p>
        <p className="text-muted-foreground mt-1 text-sm">
          {PENDING_LIST_EMPTY.message}
        </p>
      </div>
    );
  }

  return (
    <div className="workspace-table border-divider bg-surface rounded-xl border">
      <table
        role="table"
        className="w-full"
        aria-label="Pending landlord verifications"
      >
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">
              Landlord
            </th>
            <th role="columnheader" scope="col">
              ID type
            </th>
            <th role="columnheader" scope="col">
              Submitted
            </th>
            <th role="columnheader" scope="col">
              Action
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {items.map((item) => {
            const name = item.landlordName ?? "No name on their profile";
            return (
              <tr role="row" key={item.id}>
                <td role="cell">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="bg-accent text-accent-foreground grid size-9 shrink-0 place-items-center rounded-full">
                      <UserRound aria-hidden="true" className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold wrap-anywhere">{name}</p>
                      {item.landlordEmail && (
                        <p className="text-muted-foreground text-xs wrap-anywhere">
                          {item.landlordEmail}
                        </p>
                      )}
                    </div>
                  </div>
                </td>
                <td role="cell" data-label="ID type">
                  {idTypeLabel(item.idType)}
                </td>
                <td
                  role="cell"
                  data-label="Submitted"
                  className="text-muted-foreground tabular-nums"
                >
                  {formatSubmittedAt(item.submittedAt)}
                </td>
                <td role="cell">
                  <Link
                    href={reviewPagePath(item.id)}
                    className="bg-primary text-primary-foreground hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 pointer-coarse:min-h-11"
                  >
                    Review{" "}
                    <span className="sr-only">{name}&apos;s verification</span>
                    <ChevronRight aria-hidden="true" className="size-3.5" />
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
