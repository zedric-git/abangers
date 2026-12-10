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
import DashboardSidebar, { type NavItem } from "@/components/DashboardSidebar";
import type { NotificationPreview } from "@/components/DashboardNotifications";
import LogoutConfirmModal from "@/components/LogoutConfirmModal";
import SignedInOnly from "@/components/SignedInOnly";
import { logOut } from "@/lib/auth/log-out";

interface RenterDashboardShellProps {
  children: React.ReactNode;
  unreadMessagesCount: number;
  notificationPreview: NotificationPreview;
}

export default function RenterDashboardShell({
  children,
  unreadMessagesCount,
  notificationPreview,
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
    <>
      <SignedInOnly />
      <DashboardSidebar
        items={renterNavItems}
        userRoleLabel="Renter Dashboard"
        notifications={notificationPreview}
      >
        <main
          id="workspace-content"
          tabIndex={-1}
          className={`bg-background min-h-0 min-w-0 flex-1 ${
            isMessagesPage
              ? "flex flex-col overflow-hidden p-2.5 sm:p-4 lg:px-6"
              : isFindPlacePage
                ? "flex flex-col overflow-hidden p-4 md:px-6 md:pt-6 md:pb-4 xl:px-12 xl:pt-8"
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
      </DashboardSidebar>

      {/* Logout Confirmation Dialog (completes #124) */}
      <LogoutConfirmModal
        isOpen={isLogoutOpen}
        onClose={() => setIsLogoutOpen(false)}
        onConfirm={logOut}
      />
    </>
  );
}
