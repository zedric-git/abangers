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
      className="border-divider bg-accent flex flex-wrap items-center justify-between gap-x-[22px] gap-y-2.5 rounded-xl border px-[15px] py-3.5"
    >
      <div>
        <h2
          id="contact-title"
          className="text-foreground mb-[5px] text-lg font-[750] tracking-[-0.015em]"
        >
          Landlord Contact Details
        </h2>
        <p className="text-muted-foreground max-w-[70ch] text-sm">
          Create a renter account or log in to message the landlord and see
          their contact info in Abangers.
        </p>
      </div>
      <div className="flex flex-wrap gap-2 max-[639px]:w-full">
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setModalMode("login")}
          className="border-divider bg-surface text-foreground hover:border-accent-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center rounded-lg border px-[13px] py-[7px] text-[0.82rem] font-[710] transition-[background-color,border-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-[3px] active:translate-y-px max-[639px]:min-h-11 max-[639px]:flex-auto"
        >
          Log In
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setModalMode("signup")}
          className="border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center rounded-lg border px-[13px] py-[7px] text-[0.82rem] font-[710] transition-[background-color,border-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-[3px] active:translate-y-px max-[639px]:min-h-11 max-[639px]:flex-auto"
        >
          Create Renter Account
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
