import Link from "next/link";
import { AlertCircle, ArrowRight, Clock, ShieldCheck } from "lucide-react";
import type { LandlordStatus } from "@/lib/auth/landlord-status";
import {
  verificationBanner,
  type VerificationBannerView,
} from "@/lib/landlord-status-view";
import { cn } from "@/lib/utils";

type Icon = React.ComponentType<{ className?: string }>;

/** The id of the banner's title. There's at most one banner on a page. */
const TITLE_ID = "verification-banner-title";

const TONES: Record<
  VerificationBannerView["tone"],
  { icon: Icon; box: string }
> = {
  not_verified: {
    icon: ShieldCheck,
    box: "bg-warn-bg text-warn",
  },
  pending: {
    icon: Clock,
    box: "bg-warn-bg text-warn",
  },
  rejected: {
    icon: AlertCircle,
    box: "bg-danger-bg text-danger",
  },
};

/**
 * The banner under the page header on the landlord dashboard, My Posted
 * Listings and Profile pages (#205): Not verified, Pending, or Rejected
 * with the admin's reason. It keeps prompting until the landlord is
 * verified, then disappears (verificationBanner() in
 * src/lib/landlord-status-view.ts decides what it says).
 *
 * No "use client": the pages draw it on the server, and the Profile form
 * draws it in the browser.
 */
export default function VerificationBanner({
  status,
  onActionClick,
}: {
  /** From loadLandlordStatus; null (couldn't be read) shows nothing. */
  status: LandlordStatus | null;
  /** Optional click handler for the action button (e.g. smooth scroll to #verify-account). */
  onActionClick?: () => void;
}) {
  const banner = verificationBanner(status);
  if (!banner) {
    return null;
  }

  const tone = TONES[banner.tone];
  const ToneIcon = tone.icon;

  const actionButtonClass =
    "btn-surface-depth group border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[41px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3.5 text-[0.82rem] font-bold focus-visible:outline-2 pointer-coarse:min-h-11";

  return (
    <section
      aria-labelledby={TITLE_ID}
      className={cn(
        "surface-depth border-divider/60 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-[0.86rem]",
        tone.box,
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <ToneIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div className="max-w-[66ch] min-w-0">
          <h2 id={TITLE_ID} className="font-bold">
            {banner.title}
          </h2>
          {banner.reason && (
            <p className="mt-0.5 text-xs wrap-break-word opacity-90">
              <span className="font-semibold">Reason:</span> {banner.reason}
            </p>
          )}
          <p className="mt-0.5 text-xs opacity-90">{banner.message}</p>
        </div>
      </div>

      {banner.action &&
        (onActionClick ? (
          <button
            type="button"
            onClick={onActionClick}
            className={actionButtonClass}
          >
            {banner.action.label}
            <ArrowRight
              className="size-4 transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </button>
        ) : (
          <Link href={banner.action.href} className={actionButtonClass}>
            {banner.action.label}
            <ArrowRight
              className="size-4 transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        ))}
    </section>
  );
}
