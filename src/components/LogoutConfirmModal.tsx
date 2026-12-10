"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";

interface LogoutConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
}

const emptySubscribe = () => () => {};

export default function LogoutConfirmModal({
  isOpen,
  onClose,
  onConfirm,
}: LogoutConfirmModalProps) {
  const [loading, setLoading] = useState(false);
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen || !isMounted) return null;

  const handleConfirm = async () => {
    setLoading(true);
    try {
      await onConfirm();
    } catch (err) {
      console.error("Logout error:", err);
      setLoading(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-modal-title"
      className="ab-overlay-enter fixed inset-0 z-50 flex items-center justify-center bg-[#21162d8a] p-4 backdrop-blur-xs"
    >
      <div
        className="fixed inset-0"
        onClick={() => {
          if (!loading) onClose();
        }}
        aria-hidden="true"
      />
      <div className="surface-elevated ab-dialog-enter border-divider-strong bg-surface text-foreground relative z-10 w-[min(100%,460px)] overflow-hidden rounded-[13px] border p-5">
        <header className="mb-3 flex items-center justify-between gap-2">
          <h2
            id="logout-modal-title"
            className="text-[1.2rem] leading-tight font-bold tracking-[-0.02em]"
          >
            Log out?
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close dialog"
            className="border-divider-strong bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg border transition-colors focus-visible:outline-2 disabled:opacity-50 pointer-coarse:size-11"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <p className="text-muted-foreground text-sm">
          Are you sure you want to log out of your account?
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="btn-surface-depth border-divider-strong bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center rounded-lg border px-3.5 text-[0.82rem] font-[710] focus-visible:outline-2 disabled:opacity-50 pointer-coarse:min-h-11"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={loading}
            className="btn-surface-depth border-error-text/45 text-error-text hover:bg-error-bg focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center gap-2 rounded-lg border bg-transparent px-3.5 text-[0.82rem] font-[710] focus-visible:outline-2 disabled:opacity-50 pointer-coarse:min-h-11"
          >
            {loading ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Logging out…
              </>
            ) : (
              "Log out"
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
