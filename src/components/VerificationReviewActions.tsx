"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Check, Loader2, X } from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { reviewVerificationAction } from "@/app/dashboard/admin/verifications/actions";
import {
  ADMIN_VERIFICATIONS_PATH,
  REJECT_DIALOG,
  approveDialogText,
  listPathWithNotice,
  noticeAfterReview,
} from "@/lib/admin-review-view";
import {
  REJECTION_REASON_MAX_LENGTH,
  rejectionSchema,
  type VerificationReviewInput,
} from "@/lib/validations/verification";

interface VerificationReviewActionsProps {
  submissionId: string;
  /** For the Approve dialog's question; null when the profile has none. */
  landlordName: string | null;
  /** False when the photos couldn't be loaded: never approve unseen. */
  canApprove: boolean;
}

const DIALOG_CARD =
  "border-divider-strong bg-surface text-foreground gap-0 rounded-sm border p-[19px] shadow-[0_12px_34px_#130e1c6b]";
const SECONDARY_BUTTON =
  "border-divider-strong bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center rounded-sm border px-[13px] text-[0.82rem] font-[710] transition-colors focus-visible:outline-2 disabled:opacity-50 max-[720px]:min-h-11";
const APPROVE_BUTTON =
  "border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center gap-2 rounded-sm border px-[13px] text-[0.82rem] font-[710] transition-colors focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50 max-[720px]:min-h-11";
const REJECT_BUTTON =
  "border-error-text/45 text-error-text hover:bg-error-bg focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center gap-2 rounded-sm border bg-transparent px-[13px] text-[0.82rem] font-[710] transition-colors focus-visible:outline-2 disabled:opacity-50 max-[720px]:min-h-11";
// On the page, Reject sits on the left with secondary border + danger text.
const REJECT_OUTLINE_BUTTON =
  "border-divider-strong bg-surface text-error-text hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center gap-2 rounded-sm border px-[13px] text-[0.82rem] font-[710] transition-colors focus-visible:outline-2 max-[720px]:min-h-11 max-[720px]:flex-1";

/** What went wrong saving, shown in the open dialog. */
interface SaveProblem {
  message: string;
  /** Another admin got there first, or it's gone: link back to the list. */
  alreadyReviewed: boolean;
}

function SaveProblemNote({ problem }: { problem: SaveProblem }) {
  return (
    <div
      role="alert"
      className="bg-error-bg text-error-text mt-3 flex items-start gap-2 rounded-sm px-[11px] py-[9px] text-[0.82rem]"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="space-y-1">
        <p>{problem.message}</p>
        {problem.alreadyReviewed && (
          <Link
            href={ADMIN_VERIFICATIONS_PATH}
            className="font-semibold underline underline-offset-2"
          >
            Back to the list
          </Link>
        )}
      </div>
    </div>
  );
}

/**
 * The review page's Approve and Reject buttons, and the dialog each one
 * opens (S2-11.2, #256). Approve asks to confirm (it unlocks posting and
 * locks the landlord's name, and can't be undone from the app); Reject asks
 * for the reason the landlord will see. Both save through
 * reviewVerificationAction, then go back to the list with a note.
 *
 * Built on shadcn's AlertDialog and Dialog: focus moves into the dialog,
 * Escape closes it (except while saving), and the page behind can't be
 * used while it's open.
 */
export default function VerificationReviewActions({
  submissionId,
  landlordName,
  canApprove,
}: VerificationReviewActionsProps) {
  const router = useRouter();
  const [openDialog, setOpenDialog] = useState<"approve" | "reject" | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<SaveProblem | null>(null);
  const approveCancelRef = useRef<HTMLButtonElement>(null);

  // The Reject dialog's form: rejectionSchema is the reject half of
  // verificationReviewSchema, which the server checks again.
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(rejectionSchema),
    defaultValues: { submissionId, decision: "reject" as const, reason: "" },
  });
  const reason = useWatch({ control, name: "reason" }) ?? "";
  const reasonLength = reason.trim().length;

  const approveText = approveDialogText(landlordName);

  function open(dialog: "approve" | "reject") {
    setProblem(null);
    setOpenDialog(dialog);
  }

  function close() {
    // Not while saving: the answer would come back to a closed dialog.
    if (!saving) {
      setOpenDialog(null);
      setProblem(null);
    }
  }

  async function send(review: VerificationReviewInput) {
    setSaving(true);
    setProblem(null);
    try {
      const result = await reviewVerificationAction(review);
      if (result.ok) {
        // replace, not push: Back shouldn't come back to a decided review.
        // The buttons stay disabled while the list loads.
        router.replace(listPathWithNotice(noticeAfterReview(result.decision)));
        return;
      }
      setProblem({
        message: result.message,
        alreadyReviewed: result.reason === "already_reviewed",
      });
    } catch (err) {
      console.error("Review error:", err);
      setProblem({
        message:
          "We couldn't save your decision. Check your connection and try again.",
        alreadyReviewed: false,
      });
    }
    setSaving(false);
  }

  return (
    <>
      <div className="space-y-2">
        <div className="flex flex-wrap justify-end gap-[7px]">
          <button
            type="button"
            onClick={() => open("reject")}
            className={REJECT_OUTLINE_BUTTON}
          >
            Reject
          </button>
          <button
            type="button"
            onClick={() => open("approve")}
            disabled={!canApprove}
            aria-describedby={canApprove ? undefined : "approve-needs-photos"}
            className={`${APPROVE_BUTTON} max-[720px]:flex-1`}
          >
            <Check className="size-4" aria-hidden="true" />
            Approve
          </button>
        </div>
        {!canApprove && (
          <p
            id="approve-needs-photos"
            className="text-muted-foreground text-right text-xs"
          >
            You can approve once the photos load.
          </p>
        )}
      </div>

      {/* Approve: confirm first */}
      <AlertDialog
        open={openDialog === "approve"}
        onOpenChange={(next) => {
          if (!next) close();
        }}
      >
        <AlertDialogContent
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            approveCancelRef.current?.focus();
          }}
          className={DIALOG_CARD}
        >
          <header className="mb-3.5 flex items-center justify-between gap-2">
            <AlertDialogTitle className="text-[1.2rem] leading-tight font-bold tracking-[-0.02em]">
              {approveText.title}
            </AlertDialogTitle>
            <button
              type="button"
              onClick={close}
              disabled={saving}
              aria-label="Close dialog"
              className="border-divider-strong bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-grid size-9 shrink-0 cursor-pointer place-items-center rounded-sm border transition-colors focus-visible:outline-2 disabled:opacity-50 pointer-coarse:size-11"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </header>
          <AlertDialogDescription className="text-muted-foreground text-sm">
            {approveText.description}
          </AlertDialogDescription>

          {problem && <SaveProblemNote problem={problem} />}

          <div className="mt-5 flex flex-wrap items-center justify-end gap-[7px]">
            <button
              ref={approveCancelRef}
              type="button"
              onClick={close}
              disabled={saving}
              className={SECONDARY_BUTTON}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => send({ submissionId, decision: "approve" })}
              disabled={saving}
              className={APPROVE_BUTTON}
            >
              {saving ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Approving...
                </>
              ) : (
                "Confirm approval"
              )}
            </button>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reject: with the reason the landlord sees */}
      <Dialog
        open={openDialog === "reject"}
        onOpenChange={(next) => {
          if (!next) close();
        }}
      >
        <DialogContent showCloseButton={false} className={DIALOG_CARD}>
          <form
            onSubmit={handleSubmit((values) => send(values))}
            noValidate
            className="grid gap-[11px]"
          >
            <header className="mb-0.5 flex items-center justify-between gap-2">
              <DialogTitle className="text-[1.2rem] leading-tight font-bold tracking-[-0.02em]">
                {REJECT_DIALOG.title}
              </DialogTitle>
              <button
                type="button"
                onClick={close}
                disabled={saving}
                aria-label="Close dialog"
                className="border-divider-strong bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-grid size-9 shrink-0 cursor-pointer place-items-center rounded-sm border transition-colors focus-visible:outline-2 disabled:opacity-50 pointer-coarse:size-11"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </header>

            <div className="grid gap-[5px]">
              <label
                htmlFor="rejection-reason"
                className="text-[0.82rem] font-[680]"
              >
                {REJECT_DIALOG.label}
              </label>
              <DialogDescription className="text-muted-foreground text-[0.82rem]">
                {REJECT_DIALOG.hint}
              </DialogDescription>
              <textarea
                id="rejection-reason"
                rows={4}
                {...register("reason")}
                placeholder={REJECT_DIALOG.placeholder}
                aria-invalid={errors.reason ? true : undefined}
                aria-describedby={
                  errors.reason
                    ? "rejection-reason-error rejection-reason-count"
                    : "rejection-reason-count"
                }
                className="border-divider-strong bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-ring aria-invalid:border-error-text mt-1 min-h-[92px] w-full resize-y rounded-sm border px-2.5 py-[7px] text-sm focus-visible:outline-2"
              />
              <div className="flex items-start justify-between gap-3 text-[0.77rem]">
                <p
                  id="rejection-reason-error"
                  role="alert"
                  className="text-error-text"
                >
                  {errors.reason?.message}
                </p>
                <p
                  id="rejection-reason-count"
                  className={
                    reasonLength > REJECTION_REASON_MAX_LENGTH
                      ? "text-error-text shrink-0 font-semibold tabular-nums"
                      : "text-muted-foreground shrink-0 tabular-nums"
                  }
                >
                  {reasonLength}/{REJECTION_REASON_MAX_LENGTH}
                </p>
              </div>
            </div>

            {problem && <SaveProblemNote problem={problem} />}

            <div className="mt-1 flex flex-wrap items-center justify-end gap-[7px]">
              <button
                type="button"
                onClick={close}
                disabled={saving}
                className={SECONDARY_BUTTON}
              >
                Cancel
              </button>
              <button type="submit" disabled={saving} className={REJECT_BUTTON}>
                {saving ? (
                  <>
                    <Loader2
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                    Rejecting...
                  </>
                ) : (
                  "Reject verification"
                )}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
