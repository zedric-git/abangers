import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Clock,
  Plus,
  RotateCcw,
  UserRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  NEW_LISTING_PATH,
  PROFILE_PATH,
  VERIFY_ACCOUNT_PATH,
  type VerificationStatusAction,
  type VerificationStatusView,
} from "@/lib/verify-account";

type Icon = React.ComponentType<{ className?: string }>;

/** The id of the card's heading: the form moves the focus there after Submit. */
export const VERIFICATION_STATUS_HEADING_ID = "verification-status-heading";

const TONES: Record<
  VerificationStatusView["tone"],
  { icon: Icon; className: string }
> = {
  pending: {
    icon: Clock,
    className: "bg-primary text-primary-foreground",
  },
  verified: {
    icon: BadgeCheck,
    className: "bg-primary text-primary-foreground",
  },
  problem: {
    icon: AlertCircle,
    className: "bg-danger-bg text-danger",
  },
};

/**
 * Each button a card can have. A Record, so a new VerificationStatusAction
 * can't be added without its link.
 */
const ACTIONS: Record<
  VerificationStatusAction,
  { label: string; href: string; icon: Icon; reload?: boolean }
> = {
  back_to_profile: {
    label: "Back to Profile",
    href: PROFILE_PATH,
    icon: ArrowLeft,
  },
  go_to_profile: {
    label: "Go to Profile",
    href: PROFILE_PATH,
    icon: UserRound,
  },
  new_listing: { label: "Add New Listing", href: NEW_LISTING_PATH, icon: Plus },
  // A full page load, so the server checks the status again.
  try_again: {
    label: "Try again",
    href: VERIFY_ACCOUNT_PATH,
    icon: RotateCcw,
    reload: true,
  },
};

const SECONDARY_BUTTON =
  "border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[41px] items-center justify-center gap-2 rounded-lg border px-3.5 text-[0.82rem] font-bold transition-colors focus-visible:outline-2 pointer-coarse:min-h-11";
const PRIMARY_BUTTON =
  "border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-[41px] items-center justify-center gap-2 rounded-lg border px-4 text-[0.82rem] font-bold transition-colors focus-visible:outline-2 pointer-coarse:min-h-11";

/**
 * What the Verify account page (#203) shows instead of the form: the
 * verification is being reviewed, the account is verified, or something
 * stops the landlord from sending one. verifyPageView() and
 * afterSubmitView() (src/lib/verify-account.ts) decide which.
 *
 * No "use client": the page draws it on the server, and the form draws
 * the same card in the browser right after Submit.
 */
export default function VerificationStatusCard({
  status,
}: {
  status: VerificationStatusView;
}) {
  const tone = TONES[status.tone];
  const ToneIcon = tone.icon;

  return (
    <section
      aria-labelledby={VERIFICATION_STATUS_HEADING_ID}
      className="border-divider bg-surface grid justify-items-start gap-2.5 rounded-xl border p-5 sm:p-7"
    >
      <div
        className={cn(
          "inline-grid size-[42px] place-items-center rounded-[10px]",
          tone.className,
        )}
      >
        <ToneIcon className="size-5" aria-hidden="true" />
      </div>

      {/* tabIndex -1: the form can move the focus here, the mouse can't. */}
      <h2
        id={VERIFICATION_STATUS_HEADING_ID}
        tabIndex={-1}
        className="text-[20px] font-bold outline-none"
      >
        {status.title}
      </h2>
      <p className="text-muted-foreground max-w-prose text-sm">
        {status.message}
      </p>

      <div className="border-divider mt-2 flex w-full flex-wrap justify-end gap-2 border-t pt-4">
        {status.actions.map((action, index) => {
          const { label, href, icon: ActionIcon, reload } = ACTIONS[action];
          const className =
            index === status.actions.length - 1
              ? PRIMARY_BUTTON
              : SECONDARY_BUTTON;
          const content = (
            <>
              <ActionIcon className="size-4" aria-hidden="true" />
              {label}
            </>
          );

          return reload ? (
            <a key={action} href={href} className={className}>
              {content}
            </a>
          ) : (
            <Link key={action} href={href} className={className}>
              {content}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
