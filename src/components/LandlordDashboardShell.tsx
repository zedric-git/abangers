"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  Building2,
  CalendarCheck,
  Users,
  MessageSquare,
  Bell,
  User,
  LogOut,
} from "lucide-react";
import DashboardSidebar, { type NavItem } from "@/components/DashboardSidebar";
import type { NotificationPreview } from "@/components/DashboardNotifications";
import LogoutConfirmModal from "@/components/LogoutConfirmModal";
import SignedInOnly from "@/components/SignedInOnly";
import { logOut } from "@/lib/auth/log-out";

interface LandlordDashboardShellProps {
  children: React.ReactNode;
  notificationPreview: NotificationPreview;
}

export default function LandlordDashboardShell({
  children,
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
      icon: CalendarCheck,
      description: "Scheduled visits and inquiries",
    },
    {
      label: "Renter Management",
      href: "/dashboard/landlord/renter-management",
      icon: Users,
      description: "Current and prospective tenants",
    },
    {
      label: "Messages",
      href: "/dashboard/landlord/messages",
      icon: MessageSquare,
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
      icon: User,
      position: "bottom",
      description: "Personal and verification details",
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

  const isMessagesRoute = pathname.startsWith("/dashboard/landlord/messages");

  return (
    <>
      <SignedInOnly />
      <DashboardSidebar
        items={landlordNavItems}
        userRoleLabel="Landlord Dashboard"
        notifications={notificationPreview}
      >
        <main
          id="workspace-content"
          tabIndex={-1}
          className={`bg-background min-h-0 min-w-0 flex-1 ${
            isMessagesRoute
              ? "flex flex-col overflow-hidden p-2.5 sm:p-4 lg:px-6"
              : "overflow-y-auto px-4 py-6 md:px-8 md:py-8"
          }`}
        >
          {children}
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
