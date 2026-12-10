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
          className="home-outline-button max-[520px]:min-h-11"
        >
          Log in
        </button>
      ) : (
        <div className="mt-[29px] flex flex-wrap items-stretch gap-2.5 max-[760px]:mt-[23px] max-[520px]:grid max-[520px]:grid-cols-1 max-[520px]:gap-2">
          <Link
            href="/listings"
            className="bg-primary text-primary-foreground border-primary focus-visible:outline-primary inline-flex min-h-12 items-center justify-center gap-2.5 rounded-sm border px-[17px] text-[0.9375rem] leading-tight font-[750] transition-[background-color,border-color,transform] duration-150 hover:border-[#e9fbb7] hover:bg-[#e9fbb7] focus-visible:outline-2 focus-visible:outline-offset-[3px] active:translate-y-px max-[520px]:w-full max-[520px]:justify-between"
          >
            Browse rentals{" "}
            <ArrowRight aria-hidden="true" className="ml-1 size-4" />
          </Link>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
            className="home-outline-button min-h-12 px-[17px] max-[520px]:w-full max-[520px]:justify-between"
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
