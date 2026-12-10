import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  Lock,
  RotateCcw,
} from "lucide-react";
import type {
  ChecklistStepState,
  NewListingPageView,
} from "@/lib/landlord-status-view";
import { cn } from "@/lib/utils";
import { NEW_LISTING_PATH } from "@/lib/verify-account";

type Icon = React.ComponentType<{ className?: string }>;

/** Each step state's icon and colours. The state is also in words. */
const STEP_STATES: Record<
  ChecklistStepState,
  { icon: Icon; iconClassName: string; labelClassName: string }
> = {
  done: {
    icon: CheckCircle2,
    iconClassName: "text-good",
    labelClassName: "bg-good-bg text-good",
  },
  to_do: {
    icon: Circle,
    iconClassName: "text-muted-foreground",
    labelClassName: "bg-subtle text-muted-foreground",
  },
  being_reviewed: {
    icon: Clock,
    iconClassName: "text-warn",
    labelClassName: "bg-warn-bg text-warn",
  },
  rejected: {
    icon: AlertCircle,
    iconClassName: "text-danger",
    labelClassName: "bg-danger-bg text-danger",
  },
};

const ACTION_BUTTON =
  "border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[41px] shrink-0 items-center justify-center gap-2 rounded-lg border px-3.5 text-[0.82rem] font-bold transition-colors focus-visible:outline-2 pointer-coarse:min-h-11";

/**
 * What the new-listing page shows instead of the form while the landlord
 * can't post yet (#205): the two steps, each with what's left to do and
 * a button for it. Or, if their status couldn't be read, a message and
 * Try again. newListingPageView() (src/lib/landlord-status-view.ts)
 * decides which.
 *
 * Can also be rendered in-place inside the dashboard when unverified.
 */
export default function ListingChecklist({
  view,
  hideBackLink = false,
}: {
  view: Exclude<NewListingPageView, { show: "form" }>;
  hideBackLink?: boolean;
}) {
  const isProblem = view.show === "problem";
  const HeaderIcon = isProblem ? AlertCircle : Lock;

  return (
    <div className={cn(hideBackLink ? "w-full space-y-4" : "space-y-4")}>
      {!hideBackLink && (
        <>
          <Link
            href="/dashboard/landlord"
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-2 text-[0.83rem] font-semibold hover:underline"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to my listings
          </Link>
          <h1 className="text-[2.05rem] leading-[1.13] font-bold tracking-[-0.04em] sm:text-[2.625rem]">
            Add listing
          </h1>
        </>
      )}

      <section
        aria-labelledby="listing-checklist-title"
        className="border-divider bg-surface space-y-4 rounded-xl border p-5"
      >
        <div className="flex items-start gap-3">
          <div
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-[10px]",
              isProblem
                ? "bg-danger-bg text-danger"
                : "bg-accent text-accent-foreground",
            )}
          >
            <HeaderIcon className="size-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="listing-checklist-title"
              className="text-lg font-bold tracking-[-0.02em]"
            >
              {isProblem
                ? "We couldn't check your account"
                : "Complete your landlord setup"}
            </h2>
            <p className="text-muted-foreground mt-1 text-sm">
              {isProblem
                ? view.message
                : "A complete profile and verified identity are required before posting a rental. Your existing listings stay up."}
            </p>
          </div>
        </div>

        {view.show === "checklist" ? (
          <ol className="divide-divider border-divider divide-y border-t">
            {view.steps.map((step, index) => {
              const state = STEP_STATES[step.state];
              const StateIcon = state.icon;

              return (
                <li
                  key={step.title}
                  className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <StateIcon
                      className={cn(
                        "mt-0.5 size-5 shrink-0",
                        state.iconClassName,
                      )}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold">
                          {index + 1}. {step.title}
                        </h3>
                        <span
                          className={cn(
                            "rounded-[5px] px-2 py-0.5 text-[0.72rem] font-bold",
                            state.labelClassName,
                          )}
                        >
                          {step.stateLabel}
                        </span>
                      </div>
                      {step.reason && (
                        <p className="mt-1 text-xs wrap-break-word">
                          <span className="font-semibold">Reason:</span>{" "}
                          {step.reason}
                        </p>
                      )}
                      <p className="text-muted-foreground mt-0.5 text-xs">
                        {step.message}
                      </p>
                    </div>
                  </div>

                  {step.action && (
                    <Link href={step.action.href} className={ACTION_BUTTON}>
                      {step.action.label}
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        ) : (
          <a href={NEW_LISTING_PATH} className={cn(ACTION_BUTTON, "w-fit")}>
            <RotateCcw className="size-4" aria-hidden="true" />
            Try again
          </a>
        )}
      </section>
    </div>
  );
}
