"use client";

// A Client Component: its buttons open the login / sign-up popup.

import { useState } from "react";
import { LogIn, UserPlus } from "lucide-react";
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
    <div className="rounded-2xl border border-purple-200 bg-purple-50/60 p-4 shadow-xs sm:p-5 dark:border-purple-900/40 dark:bg-purple-950/30">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-bold text-purple-950 dark:text-purple-100">
            Landlord Contact Details
          </h3>
          <p className="mt-0.5 text-xs text-purple-700 dark:text-purple-300">
            Sign up or log in to message the landlord and see their contact
            info.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setModalMode("login")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-purple-200 bg-white px-4 py-2.5 text-sm font-semibold text-purple-800 shadow-xs transition-colors hover:bg-purple-50 dark:border-purple-800 dark:bg-purple-900 dark:text-purple-100 dark:hover:bg-purple-800"
          >
            <LogIn className="h-4 w-4" />
            Log In
          </button>
          <button
            type="button"
            onClick={() => setModalMode("signup")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-purple-700 active:bg-purple-800"
          >
            <UserPlus className="h-4 w-4" />
            Sign Up
          </button>
        </div>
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
    </div>
  );
}
