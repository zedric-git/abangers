import { BadgeCheck, Clock, ShieldAlert, XCircle } from "lucide-react";
import type { VerificationStatus } from "@/lib/auth/submit-verification";
import { VERIFICATION_BADGE_LABELS } from "@/lib/landlord-status-view";
import { cn } from "@/lib/utils";

type Icon = React.ComponentType<{ className?: string }>;

/** Each status's icon and colours. A Record, so a new status needs a look. */
const STYLES: Record<VerificationStatus, { icon: Icon; className: string }> = {
  not_verified: {
    icon: ShieldAlert,
    className: "bg-accent text-accent-foreground",
  },
  pending: {
    icon: Clock,
    className: "bg-warn-bg text-warn",
  },
  rejected: {
    icon: XCircle,
    className: "bg-warn-bg text-warn",
  },
  verified: {
    icon: BadgeCheck,
    className: "bg-good-bg text-good",
  },
};

/**
 * The verification badge in the Profile page's header (#205): Not
 * verified, Pending review, Rejected or Verified. It can also receive an
 * optional onClick handler to scroll to the verification section.
 *
 * No "use client": it has no state (the Profile form draws it).
 */
export default function VerificationBadge({
  verification,
  onClick,
}: {
  verification: VerificationStatus;
  onClick?: () => void;
}) {
  const { icon: StatusIcon, className } = STYLES[verification];

  const content = (
    <>
      <StatusIcon className="h-4 w-4" />
      <span className="sr-only">Account verification: </span>
      {VERIFICATION_BADGE_LABELS[verification]}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "inline-flex min-h-[26px] shrink-0 cursor-pointer items-center gap-1.5 self-start rounded-full px-2.5 py-0.5 text-xs font-bold transition-opacity hover:opacity-85 sm:self-auto",
          className,
        )}
      >
        {content}
      </button>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex min-h-[26px] shrink-0 items-center gap-1.5 self-start rounded-full px-2.5 py-0.5 text-xs font-bold sm:self-auto",
        className,
      )}
    >
      {content}
    </span>
  );
}
