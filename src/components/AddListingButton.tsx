"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, LockKeyhole, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { NEW_LISTING_PATH } from "@/lib/verify-account";

/**
 * The locked look. cn() (tailwind-merge) puts these in place of the
 * page's own colours, so the button keeps its size and shape.
 */
const LOCKED_COLOURS =
  "border-divider bg-subtle text-muted-foreground shadow-none hover:translate-y-0 hover:bg-subtle/80 hover:shadow-none";

interface AddListingButtonProps {
  /** The landlord can't post yet: isAddListingLocked(). */
  locked: boolean;
  /** The page's own look for the button: its size, shape and colours. */
  className?: string;
  /** What it says. Defaults to "Add New Listing". */
  label?: string;
}

/**
 * Every way in to the new-listing page (#205): the header buttons on the
 * dashboard and My Posted Listings, and their buttons for a first listing.
 *
 * Until the landlord can post (a complete profile and a verified account),
 * it's grey with a lock and a hover/focus tooltip. It still opens the page,
 * which then shows the checklist of what's left instead of the form
 * (newListingPageView in src/lib/landlord-status-view.ts), so the landlord
 * finds out why (including when they already have listings and don't see
 * the in-place checklist).
 */
export default function AddListingButton({
  locked,
  className,
  label = "Add listing",
}: AddListingButtonProps) {
  const [showTooltip, setShowTooltip] = useState(false);

  const baseClassName = cn(
    "btn-lime-depth inline-flex min-h-[41px] shrink-0 items-center justify-center gap-2 rounded-lg border border-primary-border bg-primary px-3.5 py-2 text-[0.82rem] font-bold whitespace-nowrap text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-coarse:min-h-11",
    className,
  );

  if (!locked) {
    return (
      <Link href={NEW_LISTING_PATH} className={baseClassName}>
        <Plus className="size-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </Link>
    );
  }

  return (
    <div className="relative inline-block">
      <Link
        href={NEW_LISTING_PATH}
        onMouseEnter={() => setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
        onFocus={() => setShowTooltip(true)}
        onBlur={() => setShowTooltip(false)}
        className={cn(baseClassName, LOCKED_COLOURS)}
      >
        <LockKeyhole className="size-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
        <span className="sr-only"> (locked)</span>
      </Link>

      {showTooltip && (
        <div
          role="tooltip"
          className="surface-elevated ab-popover-enter border-divider bg-surface text-foreground pointer-events-none absolute top-full right-0 z-50 mt-2 flex w-64 items-start gap-2.5 rounded-lg border p-3 text-xs"
        >
          <AlertCircle className="text-warn mt-0.5 size-4 shrink-0" />
          <p className="leading-snug">
            Complete your profile and verification first to post listings.
          </p>
        </div>
      )}
    </div>
  );
}
