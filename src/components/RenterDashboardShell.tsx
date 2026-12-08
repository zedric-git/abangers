"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  Search,
  Heart,
  User,
  LogOut,
  Bell,
  BookmarkCheck,
  CalendarCheck,
  MessageSquare,
} from "lucide-react";
import DashboardSidebar, { NavItem } from "@/components/DashboardSidebar";
import LogoutConfirmModal from "@/components/LogoutConfirmModal";
import SignedInOnly from "@/components/SignedInOnly";
import { logOut } from "@/lib/auth/log-out";

interface RenterDashboardShellProps {
  children: React.ReactNode;
  unreadMessagesCount: number;
  unreadNotificationsCount?: number;
}

export default function RenterDashboardShell({
  children,
  unreadMessagesCount,
  unreadNotificationsCount,
}: RenterDashboardShellProps) {
  const pathname = usePathname();
  const [isLogoutOpen, setIsLogoutOpen] = useState(false);

  // Keep window itself pinned at (0, 0) on route changes so no scroll voids appear
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  const renterNavItems: NavItem[] = [
    // Top Group
    {
      label: "Find a Place",
      href: "/dashboard/renter",
      icon: Search,
      description: "Search properties and explore listings",
    },
    {
      label: "Favorites",
      href: "/dashboard/renter/favorites",
      icon: Heart,
      description: "View and manage saved property listings",
    },
    {
      label: "My Visits",
      href: "/dashboard/renter/visits",
      icon: CalendarCheck,
      description:
        "Schedule property visits, track visit requests, and cancel appointments.",
    },
    {
      label: "My Bookings",
      href: "/dashboard/renter/bookings",
      icon: BookmarkCheck,
      description:
        "View the rooms you've reserved and reach their listings or landlords.",
    },
    {
      label: "Messages",
      href: "/dashboard/renter/messages",
      icon: MessageSquare,
      badge: unreadMessagesCount > 0 ? unreadMessagesCount : undefined,
      description:
        "Send and receive messages from landlords regarding properties and visits.",
    },

    // Bottom Group
    {
      label: "Notifications",
      href: "/dashboard/renter/notifications",
      icon: Bell,
      badge:
        unreadNotificationsCount && unreadNotificationsCount > 0
          ? unreadNotificationsCount
          : undefined,
      position: "bottom",
      description: "Recent updates and alerts",
    },
    {
      label: "Profile",
      href: "/dashboard/renter/profile",
      icon: User,
      position: "bottom",
      description: "Personal and account details",
    },
    {
      label: "Log Out",
      icon: LogOut,
      onClick: () => setIsLogoutOpen(true),
      isDanger: true,
      position: "bottom",
      description: "Sign out of your account",
    },
  ];

  const isMessagesPage = pathname?.includes("/messages");
  const isFindPlacePage = pathname === "/dashboard/renter";

  return (
    <div className="bg-background fixed inset-0 flex h-dvh flex-col overflow-hidden font-sans md:flex-row">
      {/* Signed out (e.g. Back after logging out) → home page (#252) */}
      <SignedInOnly />

      {/* Sidebar (Desktop docked + Mobile drawer & trigger) */}
      <DashboardSidebar
        items={renterNavItems}
        userRoleLabel="Renter Dashboard"
      />

      {/* Main Content Area: route-aware content scrolling */}
      <main
        className={`bg-background min-w-0 flex-1 ${
          isMessagesPage
            ? "overflow-hidden p-3 md:p-4"
            : isFindPlacePage
              ? "flex h-full flex-col overflow-hidden p-4 md:px-6 md:pt-6 md:pb-4"
              : "custom-scrollbar overflow-y-auto p-4 md:px-6 md:pt-6 md:pb-8"
        }`}
      >
        <div
          className={
            isMessagesPage || isFindPlacePage
              ? "flex h-full min-h-0 w-full flex-1 flex-col"
              : "w-full"
          }
        >
          {children}
        </div>
      </main>

      {/* Logout Confirmation Dialog (completes #124) */}
      <LogoutConfirmModal
        isOpen={isLogoutOpen}
        onClose={() => setIsLogoutOpen(false)}
        onConfirm={logOut}
      />
    </div>
  );
}
