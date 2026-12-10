import Link from "next/link";
import { ChevronRight, CircleCheck } from "lucide-react";
import type { PendingVerification } from "@/lib/auth/review-verification";
import {
  PENDING_LIST_EMPTY,
  formatSubmittedAt,
  idTypeLabel,
  reviewPagePath,
} from "@/lib/admin-review-view";

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "L";
  return parts
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

export default function PendingVerificationList({
  items,
}: {
  items: PendingVerification[];
}) {
  if (!items.length) {
    return (
      <div className="grid justify-items-center gap-[7px] px-[15px] py-10 text-center">
        <CircleCheck
          aria-hidden="true"
          className="text-accent-foreground size-6"
        />
        <h3 className="text-base font-bold tracking-[-0.012em]">
          {PENDING_LIST_EMPTY.title}
        </h3>
        <p className="text-muted-foreground text-sm">
          {PENDING_LIST_EMPTY.message}
        </p>
      </div>
    );
  }

  return (
    <table
      role="table"
      className="admin-table admin-queue-table"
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
            Submitted (PHT)
          </th>
          <th role="columnheader" scope="col">
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {items.map((item) => {
          const name = item.landlordName ?? "No name on their profile";
          return (
            <tr role="row" key={item.id}>
              <td role="cell" className="admin-queue-person">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="bg-accent text-accent-foreground inline-grid size-[30px] shrink-0 place-items-center rounded-sm text-[0.72rem] font-[740]"
                  >
                    {initialsOf(item.landlordName ?? "L")}
                  </span>
                  <div className="grid min-w-0 gap-px">
                    <strong className="text-[0.84rem] leading-snug wrap-anywhere">
                      {name}
                    </strong>
                    {item.landlordEmail && (
                      <small className="text-muted-foreground text-[0.72rem] wrap-anywhere">
                        {item.landlordEmail}
                      </small>
                    )}
                  </div>
                </div>
              </td>
              <td role="cell" data-label="ID type">
                {idTypeLabel(item.idType)}
              </td>
              <td
                role="cell"
                data-label="Submitted (PHT)"
                className="text-muted-foreground tabular-nums"
              >
                <time dateTime={item.submittedAt}>
                  {formatSubmittedAt(item.submittedAt)}
                </time>
              </td>
              <td role="cell" className="text-right">
                <Link
                  href={reviewPagePath(item.id)}
                  className="border-divider-strong bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-8 items-center gap-1 rounded-sm border px-[9px] py-1 text-[0.82rem] font-[710] whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 max-[720px]:min-h-11"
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
  );
}
