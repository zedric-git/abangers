"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Trash2, AlertTriangle, Loader2, X } from "lucide-react";
import { deleteListingAction } from "@/app/dashboard/landlord/listings/actions";

interface DeleteListingModalProps {
  isOpen: boolean;
  listingId: string;
  listingTitle: string;
  onClose: () => void;
  onSuccess: () => void;
}

export default function DeleteListingModal({
  isOpen,
  listingId,
  listingTitle,
  onClose,
  onSuccess,
}: DeleteListingModalProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || typeof window === "undefined") return null;

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);

    try {
      const res = await deleteListingAction(listingId);
      if (res.success) {
        onSuccess();
        onClose();
      } else {
        setError(res.error);
      }
    } catch (err) {
      console.error("Delete listing error:", err);
      setError("An unexpected error occurred while deleting.");
    } finally {
      setDeleting(false);
    }
  };

  return createPortal(
    <div className="ab-overlay-enter fixed inset-0 z-50 flex items-center justify-center bg-[#21162d8a] p-4 backdrop-blur-xs">
      <div className="surface-elevated ab-dialog-enter border-divider bg-surface text-foreground w-full max-w-[480px] rounded-[13px] border p-5">
        <header className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-lg font-bold">Delete listing?</h3>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            aria-label="Close dialog"
            className="border-divider hover:bg-subtle focus-visible:outline-ring grid size-9 cursor-pointer place-items-center rounded-lg border focus-visible:outline-2 disabled:opacity-50"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <p className="font-bold">{listingTitle}</p>
        <p className="text-muted-foreground mt-1.5 text-sm">
          This action cannot be undone and will permanently remove the property
          from Abangers.
        </p>

        {error && (
          <div
            role="alert"
            className="bg-danger-bg text-danger mt-3 flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-medium"
          >
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="btn-surface-depth border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center rounded-lg border px-3.5 text-[0.82rem] font-bold focus-visible:outline-2 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="btn-surface-depth border-divider bg-danger-bg text-danger focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center gap-2 rounded-lg border px-3.5 text-[0.82rem] font-bold hover:opacity-90 focus-visible:outline-2 disabled:opacity-50"
          >
            {deleting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Deleting…
              </>
            ) : (
              <>
                <Trash2 className="size-4" aria-hidden="true" />
                Delete listing
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
