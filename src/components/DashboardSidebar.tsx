"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronRight,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  UserRound,
  X,
} from "lucide-react";
import AbangersLogo from "@/components/AbangersLogo";
import DashboardNotifications, {
  type NotificationPreview,
} from "@/components/DashboardNotifications";
import SiteBrand from "@/components/SiteBrand";
import ThemeToggle from "@/components/ThemeToggle";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export interface NavItem {
  label: string;
  href?: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick?: () => void;
  isDanger?: boolean;
  position?: "top" | "bottom";
  badge?: number | string;
  description?: string;
}

interface DashboardSidebarProps {
  items: NavItem[];
  userRoleLabel: string;
  userName?: string;
  userInitials?: string;
  notifications?: NotificationPreview;
  workspaceVariant?: "default" | "admin";
  children: React.ReactNode;
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "U"
  );
}

function Navigation({
  items,
  active,
  collapsed = false,
  onSelect,
}: {
  items: NavItem[];
  active?: NavItem;
  collapsed?: boolean;
  onSelect?: () => void;
}) {
  const links = items.filter((item) => item.position !== "bottom");
  const profileItems = items.filter(
    (item) => item.position === "bottom" && !item.isDanger,
  );
  const logout = items.find((item) => item.isDanger);

  function renderItem(item: NavItem) {
    const Icon = item.icon;
    const classes = cn("workspace-nav-item", collapsed && "justify-center");
    const badge = item.badge;
    const title = [item.label, badge !== undefined ? "(" + badge + ")" : ""]
      .filter(Boolean)
      .join(" ");
    const content = (
      <>
        <Icon className="size-[18px] shrink-0" />
        <span className={collapsed ? "sr-only" : "min-w-0 flex-1"}>
          {item.label}
        </span>
        {badge !== undefined && (
          <span
            className={cn(
              "workspace-nav-badge shrink-0 rounded-[5px] bg-white/15 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
              collapsed
                ? "absolute top-0.5 right-0.5 px-1 text-[0.625rem]"
                : "ml-auto",
              active === item && "bg-accent text-accent-foreground",
            )}
          >
            {badge}
          </span>
        )}
      </>
    );

    return item.href ? (
      <Link
        key={item.label}
        href={item.href}
        title={collapsed ? title : item.description}
        aria-current={active === item ? "page" : undefined}
        className={classes}
        onClick={onSelect}
      >
        {content}
      </Link>
    ) : (
      <button
        key={item.label}
        type="button"
        title={collapsed ? title : undefined}
        className={classes}
        onClick={() => {
          onSelect?.();
          item.onClick?.();
        }}
      >
        {content}
      </button>
    );
  }

  return (
    <nav aria-label="Dashboard" className="flex min-w-0 flex-1 flex-col gap-1">
      {links.map(renderItem)}
      <div className="mt-auto flex flex-col gap-1 pt-7">
        {profileItems.map(renderItem)}
        {logout && (
          <>
            <hr className="border-on-brand/20 my-1" />
            {renderItem(logout)}
          </>
        )}
      </div>
    </nav>
  );
}

const TABLET_MEDIA_QUERY = "(min-width: 721px) and (max-width: 920px)";

function subscribeTabletMedia(onStoreChange: () => void) {
  const mql = window.matchMedia(TABLET_MEDIA_QUERY);
  mql.addEventListener("change", onStoreChange);
  return () => mql.removeEventListener("change", onStoreChange);
}

function getTabletSnapshot() {
  return window.matchMedia(TABLET_MEDIA_QUERY).matches;
}

export default function DashboardSidebar({
  items,
  userRoleLabel,
  userName,
  userInitials,
  notifications,
  workspaceVariant = "default",
  children,
}: DashboardSidebarProps) {
  const isAdmin = workspaceVariant === "admin";
  const pathname = (usePathname() || "/").replace(/\/+$/, "") || "/";
  const isTablet = useSyncExternalStore(
    subscribeTabletMedia,
    getTabletSnapshot,
    () => false,
  );
  const [manualCollapsed, setManualCollapsed] = useState<boolean | null>(null);
  const collapsed = manualCollapsed ?? isTablet;
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawerOpen = drawerPath === pathname;

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 48rem)");
    const closeOnDesktop = () => {
      if (desktop.matches) setDrawerPath(null);
    };
    const closeDrawer = () => setDrawerPath(null);
    desktop.addEventListener("change", closeOnDesktop);
    window.addEventListener("popstate", closeDrawer);
    return () => {
      desktop.removeEventListener("change", closeOnDesktop);
      window.removeEventListener("popstate", closeDrawer);
    };
  }, []);

  const active = items
    .filter(
      ({ href }) =>
        href && (pathname === href || pathname.startsWith(href + "/")),
    )
    .sort((a, b) => (b.href?.length ?? 0) - (a.href?.length ?? 0))[0];
  const profileHref = items.find((item) => item.label === "Profile")?.href;
  const notificationsHref = items.find(
    (item) => item.label === "Notifications",
  )?.href;
  const sidebarItems = items.filter(
    (item) => item.href !== notificationsHref || !notificationsHref,
  );
  const role = userRoleLabel
    .replace(" Dashboard", "")
    .replace(" workspace", "");
  const trimmedName = userName?.trim();
  const resolvedInitials =
    userInitials ?? (trimmedName ? getInitials(trimmedName) : undefined);

  return (
    <div
      data-workspace={isAdmin ? "admin" : undefined}
      className="bg-background text-foreground fixed inset-0 flex h-dvh overflow-hidden"
    >
      <a
        href="#workspace-content"
        className="focus:bg-primary focus:text-primary-foreground sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <aside
        id="dashboard-sidebar"
        aria-label={userRoleLabel}
        data-collapsed={collapsed}
        className="workspace-sidebar bg-brand text-on-brand hidden h-full shrink-0 flex-col overflow-y-auto md:flex"
      >
        <div
          className={cn(
            "mb-6 flex shrink-0 items-center justify-between gap-2",
            collapsed && "flex-col",
          )}
        >
          {collapsed ? (
            <Link
              href={isAdmin ? "/dashboard/admin" : "/"}
              aria-label={
                isAdmin ? "Abangers admin dashboard" : "Abangers home"
              }
              className={cn(
                "grid size-9 place-items-center border border-white/15 bg-[#28203a] p-1.5 shadow-[0_2px_10px_rgba(12,8,20,0.35),inset_0_1px_0_rgba(255,255,255,0.18)] transition-transform duration-200 hover:scale-[1.04]",
                isAdmin ? "rounded-sm" : "rounded-[10px]",
              )}
            >
              <AbangersLogo className="size-full" />
            </Link>
          ) : (
            <SiteBrand square={isAdmin} className="text-[1.45rem]" />
          )}
          <button
            type="button"
            aria-controls="dashboard-sidebar"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              "border-on-brand/20 text-on-brand hover:bg-on-brand/12 focus-visible:outline-primary inline-grid size-[34px] shrink-0 cursor-pointer place-items-center border transition-all duration-150 focus-visible:outline-2 active:scale-95",
              isAdmin ? "rounded-sm" : "rounded-lg",
            )}
            onClick={() => setManualCollapsed(!collapsed)}
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" className="size-[17px]" />
            ) : (
              <PanelLeftClose aria-hidden="true" className="size-[17px]" />
            )}
          </button>
        </div>
        {!collapsed && (
          <p className="text-on-brand-muted mb-2 px-2.5 text-xs font-semibold">
            {userRoleLabel}
          </p>
        )}
        <Navigation
          items={sidebarItems}
          active={active}
          collapsed={collapsed}
        />
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="workspace-topbar">
          <div className="flex min-w-0 items-center gap-2.5">
            <Sheet
              open={drawerOpen}
              onOpenChange={(open) => setDrawerPath(open ? pathname : null)}
            >
              <SheetTrigger asChild>
                <button
                  type="button"
                  aria-label="Open navigation menu"
                  className={cn(
                    "bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-grid size-11 shrink-0 cursor-pointer place-items-center border focus-visible:outline-2 md:hidden",
                    isAdmin
                      ? "border-divider-strong rounded-sm"
                      : "border-divider rounded-lg",
                  )}
                >
                  <Menu aria-hidden="true" className="size-5" />
                </button>
              </SheetTrigger>
              <SheetContent
                side="left"
                showCloseButton={false}
                aria-describedby={undefined}
                className="workspace-drawer bg-brand text-on-brand w-[min(17rem,86vw)] gap-0 overflow-y-auto border-0 p-4 md:hidden"
              >
                <SheetTitle className="sr-only">{userRoleLabel}</SheetTitle>
                <div className="mb-5 flex shrink-0 items-center justify-between gap-2">
                  <SiteBrand square={isAdmin} />
                  <SheetClose
                    aria-label="Close navigation menu"
                    className={cn(
                      "border-on-brand/25 hover:bg-on-brand/10 grid size-11 cursor-pointer place-items-center border",
                      isAdmin ? "rounded-sm" : "rounded-lg",
                    )}
                  >
                    <X aria-hidden="true" className="size-5" />
                  </SheetClose>
                </div>
                <Navigation
                  items={sidebarItems}
                  active={active}
                  onSelect={() => setDrawerPath(null)}
                />
              </SheetContent>
            </Sheet>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="text-muted-foreground hidden sm:inline">
                {role}
              </span>
              <ChevronRight
                aria-hidden="true"
                className="text-muted-foreground hidden size-3 shrink-0 sm:inline"
              />
              <span className="truncate font-semibold">
                {active?.label ?? "Dashboard"}
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle
              className={
                isAdmin ? "border-divider-strong rounded-sm" : undefined
              }
            />
            {notifications && notificationsHref && (
              <DashboardNotifications key={pathname} preview={notifications} />
            )}
            {profileHref && (
              <Link
                href={profileHref}
                aria-label={
                  trimmedName ? `Profile for ${trimmedName}` : "Profile"
                }
                title={trimmedName ? `Profile for ${trimmedName}` : "Profile"}
                className={cn(
                  "bg-accent text-accent-foreground hover:ring-ring focus-visible:outline-ring ml-0.5 grid size-9 shrink-0 place-items-center text-xs font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] transition-all duration-150 hover:-translate-y-px hover:ring-1 focus-visible:outline-2 focus-visible:outline-offset-2 active:translate-y-0 active:scale-95 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] pointer-coarse:size-11",
                  isAdmin ? "rounded-sm" : "rounded-full",
                )}
              >
                {resolvedInitials ? (
                  <span aria-hidden="true">{resolvedInitials}</span>
                ) : (
                  <UserRound aria-hidden="true" className="size-[18px]" />
                )}
              </Link>
            )}
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
