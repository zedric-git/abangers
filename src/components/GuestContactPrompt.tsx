"use client";

// A Client Component: its buttons open the login / sign-up popup.

import { useState } from "react";
import LandlordAuthModal from "@/components/LandlordAuthModal";

interface GuestContactPromptProps {
  /** The listing on this page, to come back to after logging in. */
  listingId: string;
  listingTitle: string;
}

/**
 * What a guest sees on /listings/<id> in place of the landlord's contact
 * details (#333): guests can't read them (#338), so the box asks them to
 * sign up or log in instead.
 *
 * Logging in comes back to this listing's page, which sends a renter on to
 * their dashboard's page for it. A new account goes through profile setup
 * first, like any sign-up (the popup does that).
 */
export default function GuestContactPrompt({
  listingId,
  listingTitle,
}: GuestContactPromptProps) {
  // Which form the popup opens on, or null while it's closed.
  const [modalMode, setModalMode] = useState<"login" | "signup" | null>(null);

  return (
    <section
      aria-labelledby="contact-title"
      className="bg-accent grid gap-3 rounded-lg p-3.5"
    >
      <div>
        <h2
          id="contact-title"
          className="text-foreground mb-1 text-base font-[750] tracking-[-0.015em]"
        >
          Contact the landlord
        </h2>
        <p className="text-muted-foreground text-sm leading-relaxed text-pretty">
          Create a free renter account or log in to message the landlord, view
          contact details, and book visits.
        </p>
      </div>
      <div className="grid gap-2">
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setModalMode("signup")}
          className="btn-lime-depth border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg border px-4 py-2 text-sm font-bold transition-[background-color,border-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-[3px] active:translate-y-px"
        >
          Create Renter Account
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setModalMode("login")}
          className="btn-surface-depth border-divider bg-surface text-foreground hover:border-accent-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg border px-4 py-2 text-sm font-bold transition-[background-color,border-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-[3px] active:translate-y-px"
        >
          Log in
        </button>
      </div>

      {/* Mounted only while open, so each opening starts on its own form. */}
      {modalMode && (
        <LandlordAuthModal
          isOpen
          onClose={() => setModalMode(null)}
          initialMode={modalMode}
          initialRole="renter"
          promptTitle="Create an account to contact the landlord"
          promptDescription={`Sign up or log in as a renter to message the landlord of "${listingTitle}" and see their contact info.`}
          redirectTo={`/listings/${listingId}`}
        />
      )}
    </section>
  );
}
