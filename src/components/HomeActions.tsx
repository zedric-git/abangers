"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import LandlordAuthModal from "@/components/LandlordAuthModal";

export default function HomeActions({
  placement,
}: {
  placement: "header" | "hero";
}) {
  const [open, setOpen] = useState(false);
  const isHeader = placement === "header";

  return (
    <>
      {isHeader ? (
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          className="home-outline-button"
        >
          Log in
        </button>
      ) : (
        <div className="mt-7 flex flex-wrap gap-2.5">
          <Link
            href="/listings"
            className="bg-primary text-primary-foreground hover:bg-primary-hover focus-visible:outline-primary inline-flex min-h-12 items-center justify-center gap-3 rounded-sm px-[17px] text-[0.9375rem] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4"
          >
            Browse rentals <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
            className="home-outline-button min-h-12"
          >
            Post a rental property
          </button>
        </div>
      )}

      {open && (
        <LandlordAuthModal
          isOpen={open}
          onClose={() => setOpen(false)}
          initialMode={isHeader ? "login" : "signup"}
          initialRole="landlord"
        />
      )}
    </>
  );
}
