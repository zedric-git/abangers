"use client";

import { useState } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { logOut } from "@/lib/auth/log-out";
import LandlordAuthModal from "@/components/LandlordAuthModal";
import LogoutConfirmModal from "@/components/LogoutConfirmModal";

interface HeaderAuthButtonsProps {
  isAuthenticated: boolean;
  dashboardPath: string | null;
}

export default function HeaderAuthButtons({
  isAuthenticated,
  dashboardPath,
}: HeaderAuthButtonsProps) {
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"login" | "signup">("login");
  const [isLogoutOpen, setIsLogoutOpen] = useState(false);

  if (isAuthenticated) {
    return (
      <>
        <div className="flex items-center gap-[9px] max-[639px]:gap-[5px]">
          {dashboardPath && (
            <Link
              href={dashboardPath}
              className="public-header-button bg-accent text-accent-foreground"
            >
              My Dashboard
            </Link>
          )}
          <button
            type="button"
            onClick={() => setIsLogoutOpen(true)}
            aria-label="Log out"
            className="public-header-button gap-1"
            title="Log out"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Log Out</span>
          </button>
        </div>

        <LogoutConfirmModal
          isOpen={isLogoutOpen}
          onClose={() => setIsLogoutOpen(false)}
          onConfirm={logOut}
        />
      </>
    );
  }

  return (
    <>
      <div className="flex items-center gap-[9px] max-[639px]:gap-[5px]">
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => {
            setModalMode("login");
            setIsAuthModalOpen(true);
          }}
          className="public-header-button"
        >
          Log In
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => {
            setModalMode("signup");
            setIsAuthModalOpen(true);
          }}
          className="public-header-button border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover"
        >
          Sign Up
        </button>
      </div>

      {isAuthModalOpen && (
        <LandlordAuthModal
          isOpen
          onClose={() => setIsAuthModalOpen(false)}
          initialMode={modalMode}
          initialRole="renter"
        />
      )}
    </>
  );
}
