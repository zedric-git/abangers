"use client";

import { useRef, type RefObject } from "react";
import Link from "next/link";
import { AlertCircle, ExternalLink } from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/** Why Publish / Save failed, as the listing form shows it (#221). */
export interface ListingSaveError {
  /** Optional custom heading (e.g. "Couldn't save your draft"). */
  title?: string;
  /** The server action's message, shown as it is. */
  message: string;
  /** The fix is on the Profile page, so the card links there. */
  fixOnProfilePage: boolean;
}

interface ListingSaveErrorModalProps {
  /** The error to show. null keeps the card closed. */
  error: ListingSaveError | null;
  isEditing: boolean;
  onClose: () => void;
  /** Gets the focus back when the card closes: the Publish / Save button. */
  returnFocusRef: RefObject<HTMLElement | null>;
}

const SECONDARY_BUTTON =
  "border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center rounded-lg border px-3.5 text-[0.82rem] font-bold transition-colors focus-visible:outline-2";
const PRIMARY_BUTTON =
  "border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 text-[0.82rem] font-bold transition-colors focus-visible:outline-2";

/**
 * The card that pops up over the listing form when Publish Listing Now
 * or Save Listing Changes fails (#221). Those buttons are at the bottom
 * of a long preview, so an error at the top of the page went unseen.
 *
 * Built on shadcn's AlertDialog: focus moves into the card, Escape
 * closes it, and the page behind can't be scrolled or clicked while it's
 * open. Screen readers announce it as an alert.
 */
export default function ListingSaveErrorModal({
  error,
  isEditing,
  onClose,
  returnFocusRef,
}: ListingSaveErrorModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <AlertDialog
      open={error !== null}
      onOpenChange={(open) => {
        // Called when Escape closes the card.
        if (!open) onClose();
      }}
    >
      <AlertDialogContent
        // Start on Close. AlertDialog would focus an AlertDialogCancel, but
        // shadcn's one is styled with theme colours this app doesn't define,
        // so Close is a plain button.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          closeButtonRef.current?.focus();
        }}
        // When the card closes, go back to the button that saved, not the
        // top of the page. (That button was disabled while saving, so the
        // browser had already taken the focus off it.)
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocusRef.current?.focus();
        }}
        className="border-divider bg-surface text-foreground gap-0 rounded-[13px] border p-5 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <div className="bg-danger-bg text-danger grid size-10 shrink-0 place-items-center rounded-lg">
            <AlertCircle className="size-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <AlertDialogTitle className="text-lg font-bold">
              {error?.title ??
                (isEditing
                  ? "Couldn't save your changes"
                  : "Couldn't publish your listing")}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground mt-1.5 text-sm">
              {error?.message}
            </AlertDialogDescription>
            {error?.fixOnProfilePage && (
              <p className="text-muted-foreground mt-2 text-xs">
                Your Profile page opens in a new tab, so you won&apos;t lose
                what you&apos;ve entered here.
              </p>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className={
              error?.fixOnProfilePage ? SECONDARY_BUTTON : PRIMARY_BUTTON
            }
          >
            Close
          </button>
          {error?.fixOnProfilePage && (
            <Link
              href="/dashboard/landlord/profile"
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className={PRIMARY_BUTTON}
            >
              <ExternalLink className="size-4" aria-hidden="true" />
              Open Profile page
              <span className="sr-only">(opens in a new tab)</span>
            </Link>
          )}
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
