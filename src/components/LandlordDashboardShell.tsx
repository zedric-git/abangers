"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  Building2,
  CalendarDays,
  UsersRound,
  MessagesSquare,
  Bell,
  CircleUser,
  LogOut,
} from "lucide-react";
import DashboardSidebar, { type NavItem } from "@/components/DashboardSidebar";
import type { NotificationPreview } from "@/components/DashboardNotifications";
import LogoutConfirmModal from "@/components/LogoutConfirmModal";
import SignedInOnly from "@/components/SignedInOnly";
import { logOut } from "@/lib/auth/log-out";

interface LandlordDashboardShellProps {
  children: React.ReactNode;
  userName?: string;
  unreadMessagesCount?: number;
  notificationPreview: NotificationPreview;
}

export default function LandlordDashboardShell({
  children,
  userName,
  unreadMessagesCount = 0,
  notificationPreview,
}: LandlordDashboardShellProps) {
  const pathname = usePathname();
  const [isLogoutOpen, setIsLogoutOpen] = useState(false);

  // Keep window itself pinned at (0, 0) on route changes so no scroll voids appear
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  const landlordNavItems: NavItem[] = [
    // Top Group
    {
      label: "My Listings",
      href: "/dashboard/landlord",
      icon: Building2,
      description: "Manage properties and listings",
    },
    {
      label: "Visit Requests",
      href: "/dashboard/landlord/visit-requests",
      icon: CalendarDays,
      description: "Scheduled visits and inquiries",
    },
    {
      label: "Renter Management",
      href: "/dashboard/landlord/renter-management",
      icon: UsersRound,
      description: "Current and prospective tenants",
    },
    {
      label: "Messages",
      href: "/dashboard/landlord/messages",
      icon: MessagesSquare,
      badge: unreadMessagesCount > 0 ? unreadMessagesCount : undefined,
      description: "Direct chat with renters",
    },

    // Bottom Group
    {
      label: "Notifications",
      href: "/dashboard/landlord/notifications",
      icon: Bell,
      position: "bottom",
      description: "Recent updates and alerts",
    },
    {
      label: "Profile",
      href: "/dashboard/landlord/profile",
      icon: CircleUser,
      position: "bottom",
      description: "Personal and verification details",
    },
    {
      label: "Log out",
      icon: LogOut,
      onClick: () => setIsLogoutOpen(true),
      isDanger: true,
      position: "bottom",
      description: "Sign out of your account",
    },
  ];

  const isMessagesRoute = pathname.startsWith("/dashboard/landlord/messages");

  return (
    <>
      <SignedInOnly />
      <DashboardSidebar
        items={landlordNavItems}
        userRoleLabel="Landlord workspace"
        userName={userName}
        notifications={notificationPreview}
      >
        <main
          id="workspace-content"
          tabIndex={-1}
          className={`bg-background relative min-h-0 min-w-0 flex-1 ${
            isMessagesRoute
              ? "flex flex-col overflow-hidden px-[clamp(13px,3.6vw,53px)] py-[clamp(10px,2dvh,18px)]"
              : "overflow-y-auto px-[clamp(13px,3.6vw,53px)] py-5 md:py-8"
          }`}
        >
          {/* Subtle top-right ambient tint, kept clear of the left active-tab seam */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_55%_65%_at_86%_0%,rgba(95,62,135,0.055),transparent_72%)] dark:bg-[radial-gradient(ellipse_55%_65%_at_86%_0%,rgba(221,243,152,0.045),transparent_72%)]"
          />
          <div
            className={
              isMessagesRoute
                ? "relative z-10 mx-auto flex min-h-0 w-full max-w-[1450px] flex-1 flex-col"
                : "workspace-enter relative z-10 mx-auto w-full max-w-[1450px]"
            }
          >
            {children}
          </div>
        </main>
      </DashboardSidebar>

      {/* Logout Confirmation Dialog */}
      <LogoutConfirmModal
        isOpen={isLogoutOpen}
        onClose={() => setIsLogoutOpen(false)}
        onConfirm={logOut}
      />
    </>
  );
}
