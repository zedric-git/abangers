"use client";

import { useState, useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Home, PanelLeft, Sun, Moon, Menu, X } from "lucide-react";

export interface NavItem {
  label: string;
  href?: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick?: () => void;
  isDanger?: boolean;
  position?: "top" | "bottom";
  isActive?: boolean;
  badge?: number | string;
  description?: string;
}

interface DashboardSidebarProps {
  items: NavItem[];
  userRoleLabel?: string;
}

const emptySubscribe = () => () => {};

export default function DashboardSidebar({
  items,
  userRoleLabel = "Landlord Dashboard",
}: DashboardSidebarProps) {
  const pathname = usePathname();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();

  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  // Before mount the theme is unknown; assume the default (light).
  const isDark = isMounted ? resolvedTheme === "dark" : false;
  const ThemeIcon = isDark ? Sun : Moon;
  const themeTooltip = isDark ? "Switch to Light Mode" : "Switch to Dark Mode";

  // Auto-close mobile drawer on route changes
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setIsMobileOpen(false);
  }

  // Handle browser back/forward navigation
  useEffect(() => {
    const handlePopState = () => setIsMobileOpen(false);
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Lock body scroll and handle Escape key while mobile drawer is open
  useEffect(() => {
    if (!isMobileOpen) return;

    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsMobileOpen(false);
      }
    };

    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setIsMobileOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [isMobileOpen]);

  const topItems = items.filter((item) => item.position !== "bottom");
  const bottomItems = items.filter((item) => item.position === "bottom");
  const bottomNavItems = bottomItems.filter((item) => !item.isDanger);
  const dangerBottomItems = bottomItems.filter((item) => item.isDanger);

  // Dynamically identify the single active page
  const activeHref = (() => {
    const itemsWithHref = items.filter(
      (item): item is NavItem & { href: string } => Boolean(item.href),
    );

    const normalizedCurrent = pathname.replace(/\/+$/, "") || "/";

    // 1. Exact match takes precedence
    const exactMatch = itemsWithHref.find((item) => {
      const normalizedHref = item.href.replace(/\/+$/, "") || "/";
      return normalizedHref === normalizedCurrent;
    });
    if (exactMatch) return exactMatch.href;

    // 2. Longest prefix match for nested routes
    const prefixMatches = itemsWithHref
      .filter((item) => {
        const normalizedHref = item.href.replace(/\/+$/, "");
        return (
          normalizedHref !== "" &&
          normalizedCurrent.startsWith(normalizedHref + "/")
        );
      })
      .sort((a, b) => b.href.length - a.href.length);

    if (prefixMatches.length > 0) {
      return prefixMatches[0].href;
    }

    return null;
  })();

  // Render items inside the mobile slide-over drawer (clean inset capsule style)
  const renderMobileItem = (
    item: NavItem,
    index: number,
    onSelect?: () => void,
  ) => {
    const Icon = item.icon;
    const isActive =
      typeof item.isActive === "boolean"
        ? item.isActive
        : item.href
          ? item.href === activeHref
          : false;

    const baseClasses =
      "flex items-center gap-3 w-full px-3.5 py-3 text-sm font-medium transition-colors duration-150 rounded-xl";

    const activeClasses = isActive
      ? "bg-white text-[#6C5CE7] font-bold shadow-xs dark:bg-purple-600 dark:text-white dark:shadow-sm"
      : item.isDanger
        ? "text-rose-200 hover:bg-rose-500/20 hover:text-rose-100"
        : "text-white/80 hover:bg-white/10 hover:text-white";

    const content = (
      <>
        <Icon className="h-5 w-5 shrink-0" />
        <span className="truncate">{item.label}</span>
        {item.badge !== undefined && (
          <span
            className={`ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold ${
              isActive
                ? "bg-[#6C5CE7] text-white dark:bg-purple-900 dark:text-purple-100"
                : "bg-white/20 text-white"
            }`}
          >
            {item.badge}
          </span>
        )}
      </>
    );

    const handleClick = () => {
      if (item.onClick) item.onClick();
      if (onSelect) onSelect();
    };

    if (item.href) {
      return (
        <Link
          key={item.href || index}
          href={item.href}
          onClick={() => {
            if (onSelect) onSelect();
          }}
          className={`${baseClasses} ${activeClasses}`}
        >
          {content}
        </Link>
      );
    }

    return (
      <button
        key={item.label || index}
        type="button"
        onClick={handleClick}
        className={`${baseClasses} ${activeClasses}`}
      >
        {content}
      </button>
    );
  };

  const renderMobileThemeToggle = () => (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium text-white/80 transition-colors duration-150 hover:bg-white/10 hover:text-white"
      aria-label={themeTooltip}
    >
      <ThemeIcon className="h-5 w-5 shrink-0 text-amber-300 transition-transform duration-300" />
      <div className="flex flex-1 items-center justify-between">
        <span>Theme</span>
        <span className="rounded-md border border-white/20 bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-white uppercase">
          {isDark ? "Dark" : "Light"}
        </span>
      </div>
    </button>
  );

  /*
    Left inset for inactive desktop rows (nav items, theme toggle, divider).

    Rows are anchored on the LEFT in both states, so their icon stays at
    x = 30px from the sidebar's edge the whole time, the same spot as the
    active tab's icon (nav pl-3.5 + tab pl-4 = 14 + 16):
      expanded:  14 + px-4 (16)                 = 30
      collapsed: 14 + ml-1.5 (6) + px-2.5 (10)  = 30

    Only the row's right edge (fixed mr-5 from the sidebar's edge) follows
    the sidebar while it animates, so icons don't jump when toggling. Fully
    collapsed (80px), the row spans x 20 to 60: a 40px hover box centered on
    the icon. Rows use py-3 in both states (44px tall, like the active tab)
    so the stack doesn't shift vertically either.
  */
  const desktopRowInset = (collapsed: boolean) =>
    collapsed ? "ml-1.5 px-2.5" : "px-4";

  // Render items on desktop sidebar (seamless active tab merging into main content)
  const renderDesktopItem = (
    item: NavItem,
    index: number,
    collapsed: boolean,
  ) => {
    const Icon = item.icon;
    const isActive =
      typeof item.isActive === "boolean"
        ? item.isActive
        : item.href
          ? item.href === activeHref
          : false;

    const tooltipText = item.description
      ? `${item.label} — ${item.description}`
      : item.badge !== undefined
        ? `${item.label} (${item.badge})`
        : item.label;

    // Seamless active tab merging cleanly into the main content
    if (isActive) {
      const activeClasses = collapsed
        ? "relative z-20 flex h-11 w-[calc(100%+2px)] -mr-[2px] items-center pl-4 text-[#6C5CE7] font-bold dark:text-[#A78BFA]"
        : "relative z-20 flex h-11 w-[calc(100%+2px)] -mr-[2px] items-center gap-3 pl-4 pr-3 text-sm font-bold text-[#6C5CE7] dark:text-[#A78BFA]";

      const content = (
        <>
          {/*
            Active tab background, drawn as one SVG so every piece shares a
            single fill color. `fill-background` reads the same animated
            --background variable as <main> (see globals.css), so the tab
            and the content can't drift apart during theme changes. Don't
            give this SVG its own color transition.

            The SVG is `w-full`, so it follows the link's width while the
            sidebar animates between collapsed and expanded. There is no
            viewBox: 1 SVG unit = 1 CSS pixel, and shapes are positioned with
            percentages instead of a hard-coded width.

            Vertical layout (84px tall, link sits in the middle 44px):
              y 0–20   top concave curve
              y 20–64  tab body (same height as the h-11 link)
              y 64–84  bottom concave curve
          */}
          <svg
            className="fill-background pointer-events-none absolute -top-5 right-0 h-[84px] w-full"
            aria-hidden="true"
          >
            {/* Tab body, rounded on the left */}
            <rect y="20" width="100%" height="44" rx="16" />
            {/* Squares off the right-hand corners so the body meets main flush */}
            <rect x="50%" y="20" width="50%" height="44" />
            {/*
              Concave curves, anchored to the right edge: this nested SVG's
              origin sits at x = 100%, so the paths draw leftwards using
              negative x. To hide subpixel seams, each curve reaches 2px into
              the tab body (V 22 / V 62) instead of stopping exactly at its
              edge, and includes a 2px strip at the right edge that overlaps
              main (the link is 2px wider than the nav, see -mr-[2px]).
            */}
            <svg x="100%" overflow="visible">
              <path d="M 0 0 H -2 A 20 20 0 0 1 -22 20 V 22 H 0 Z" />
              <path d="M 0 84 H -2 A 20 20 0 0 0 -22 64 V 62 H 0 Z" />
            </svg>
          </svg>

          <Icon className="relative z-10 h-5 w-5 shrink-0" />
          {!collapsed ? (
            <>
              <span className="relative z-10 truncate">{item.label}</span>
              {item.badge !== undefined && (
                <span className="relative z-10 ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-[#6C5CE7] px-1.5 text-[10px] font-bold text-white shadow-xs dark:bg-[#A78BFA] dark:text-zinc-900">
                  {item.badge}
                </span>
              )}
            </>
          ) : (
            item.badge !== undefined && (
              <span
                className="absolute top-2.5 right-2 z-10 flex h-2 w-2 rounded-full bg-[#6C5CE7] dark:bg-[#A78BFA]"
                aria-label={`${item.label}: ${item.badge}`}
              />
            )
          )}
        </>
      );

      if (item.href) {
        return (
          <Link
            key={item.href || index}
            href={item.href}
            className={activeClasses}
            title={collapsed ? tooltipText : undefined}
          >
            {content}
          </Link>
        );
      }

      return (
        <button
          key={item.label || index}
          type="button"
          onClick={item.onClick}
          className={activeClasses}
          title={collapsed ? tooltipText : undefined}
        >
          {content}
        </button>
      );
    }

    // Inactive desktop items: inset with mr-5 so hover rectangles do not collide with curves
    const inactiveClasses = `relative flex items-center gap-3 mr-5 py-3 text-sm font-medium rounded-xl transition-colors duration-150 ${desktopRowInset(
      collapsed,
    )} ${
      item.isDanger
        ? "text-rose-200 hover:bg-rose-500/20 hover:text-rose-100"
        : "text-white/80 hover:bg-white/10 hover:text-white"
    }`;

    const content = (
      <>
        <Icon className="h-5 w-5 shrink-0" />
        {!collapsed ? (
          <>
            <span className="truncate">{item.label}</span>
            {item.badge !== undefined && (
              <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-white/20 px-1.5 text-[10px] font-bold text-white">
                {item.badge}
              </span>
            )}
          </>
        ) : (
          item.badge !== undefined && (
            <span
              className="absolute top-2.5 right-3 flex h-2 w-2 rounded-full bg-amber-300"
              aria-label={`${item.label}: ${item.badge}`}
            />
          )
        )}
      </>
    );

    if (item.href) {
      return (
        <Link
          key={item.href || index}
          href={item.href}
          className={inactiveClasses}
          title={collapsed ? tooltipText : undefined}
        >
          {content}
        </Link>
      );
    }

    return (
      <button
        key={item.label || index}
        type="button"
        onClick={item.onClick}
        className={inactiveClasses}
        title={collapsed ? tooltipText : undefined}
      >
        {content}
      </button>
    );
  };

  const renderDesktopThemeToggle = (collapsed: boolean) => (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className={`mr-5 flex items-center gap-3 rounded-xl py-3 text-sm font-medium text-white/80 transition-colors duration-150 hover:bg-white/10 hover:text-white ${desktopRowInset(
        collapsed,
      )}`}
      title={themeTooltip}
      aria-label={themeTooltip}
    >
      <ThemeIcon className="h-5 w-5 shrink-0 text-amber-300 transition-transform duration-300" />
      {!collapsed && (
        // flex-1 + justify-between pushes the badge to the right, where the
        // row's px-4 keeps it 16px from the hover shade's edge, mirroring the
        // icon's 16px inset on the left. gap-2 keeps it off the label.
        // min-w-0 + overflow-hidden: clip (like the other rows' `truncate`
        // labels) instead of spilling past the sidebar while it animates open.
        <div className="flex min-w-0 flex-1 items-center justify-between gap-2 overflow-hidden whitespace-nowrap">
          <span>Theme</span>
          <span className="rounded-md border border-white/20 bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-white uppercase">
            {isDark ? "Dark" : "Light"}
          </span>
        </div>
      )}
    </button>
  );

  return (
    <>
      {/* Mobile Top Navigation Bar */}
      <header className="flex h-16 w-full shrink-0 items-center justify-between border-b border-purple-800/20 bg-[#6C5CE7] px-4 text-white md:hidden dark:border-white/10 dark:bg-[#1E1736]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsMobileOpen(true)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-white/80 transition-colors hover:bg-white/15 hover:text-white"
            aria-label="Open navigation menu"
            aria-expanded={isMobileOpen}
            aria-controls="mobile-navigation-drawer"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link
            href="/"
            className="flex items-center gap-2.5 transition-opacity hover:opacity-90"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-[#6C5CE7] shadow-sm">
              <Home className="h-4 w-4" />
            </div>
            <div className="flex flex-col leading-tight">
              <span className="text-sm font-extrabold tracking-tight text-white">
                Abangers
              </span>
              <span className="text-[9px] font-bold tracking-wider text-white/70 uppercase">
                {userRoleLabel}
              </span>
            </div>
          </Link>
        </div>

        {/* Quick mobile theme toggle on header right */}
        <button
          type="button"
          onClick={() => setTheme(isDark ? "light" : "dark")}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-white/80 transition-colors hover:bg-white/15 hover:text-white"
          aria-label={themeTooltip}
          title={themeTooltip}
        >
          <ThemeIcon className="h-4.5 w-4.5 text-amber-300" />
        </button>
      </header>

      {/* Mobile Backdrop & Slide-Over Drawer */}
      <div
        id="mobile-navigation-drawer"
        className={`fixed inset-0 z-50 flex transition-opacity duration-300 md:hidden ${
          isMobileOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
        role="dialog"
        aria-modal="true"
        aria-label="Mobile Navigation Menu"
      >
        {/* Backdrop Overlay */}
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs"
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
        />

        {/* Drawer Sidebar */}
        <aside
          className={`relative flex h-full w-72 flex-col bg-[#6C5CE7] text-white shadow-2xl transition-transform duration-300 ease-in-out dark:bg-[#1E1736] ${
            isMobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          {/* Drawer Header */}
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/15 px-4">
            <Link
              href="/"
              onClick={() => setIsMobileOpen(false)}
              className="flex items-center gap-2.5 overflow-hidden"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#6C5CE7] shadow-sm">
                <Home className="h-4 w-4" />
              </div>
              <div className="flex flex-col leading-tight">
                <span className="text-sm font-extrabold tracking-tight text-white">
                  Abangers
                </span>
                <span className="text-[9px] font-bold tracking-wider text-white/70 uppercase">
                  {userRoleLabel}
                </span>
              </div>
            </Link>

            <button
              type="button"
              onClick={() => setIsMobileOpen(false)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white/80 transition-colors hover:bg-white/15 hover:text-white"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Drawer Navigation Items */}
          <nav className="custom-scrollbar flex flex-1 flex-col overflow-y-auto px-3.5 py-4">
            <div className="space-y-1.5">
              {topItems.map((item, index) =>
                renderMobileItem(item, index, () => setIsMobileOpen(false)),
              )}
            </div>

            <div className="mt-auto shrink-0 space-y-1.5 border-t border-white/15 pt-3">
              {bottomNavItems.map((item, index) =>
                renderMobileItem(item, index + topItems.length, () =>
                  setIsMobileOpen(false),
                ),
              )}

              {renderMobileThemeToggle()}

              {dangerBottomItems.map((item, index) =>
                renderMobileItem(
                  item,
                  index + topItems.length + bottomNavItems.length + 1,
                  () => setIsMobileOpen(false),
                ),
              )}
            </div>
          </nav>
        </aside>
      </div>

      {/* Desktop Persistent Sidebar with Seamless Active Tab */}
      <aside
        className={`relative hidden h-full shrink-0 flex-col bg-[#6C5CE7] text-white transition-all duration-300 md:flex dark:bg-[#1E1736] ${
          isCollapsed ? "w-20" : "w-60"
        }`}
      >
        {/*
          Header / Brand. pl-3.5 / pr-5 match the nav rows' insets (nav
          pl-3.5, rows mr-5), so the logo's left edge and the chevron's
          right edge line up with the rows below, in both states.
        */}
        {/* Desktop Header / Brand & Collapse Toggle */}
        <div
          className={`flex h-20 shrink-0 items-center pt-2 ${
            isCollapsed ? "justify-center px-0" : "justify-between pr-5 pl-3.5"
          }`}
        >
          {isCollapsed ? (
            <button
              type="button"
              onClick={() => setIsCollapsed(false)}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white/80 transition-colors hover:bg-white/15 hover:text-white"
              title="Expand Sidebar"
              aria-label="Expand Sidebar"
            >
              <PanelLeft className="h-5 w-5" />
            </button>
          ) : (
            <>
              <Link
                href="/"
                className="flex items-center gap-3 overflow-hidden"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#6C5CE7] shadow-sm">
                  <Home className="h-5 w-5" />
                </div>
                <div className="flex flex-col leading-tight whitespace-nowrap">
                  <span className="text-base font-extrabold tracking-tight text-white">
                    Abangers
                  </span>
                  <span className="text-[9px] font-bold tracking-wider text-white/70 uppercase">
                    {userRoleLabel}
                  </span>
                </div>
              </Link>

              <button
                type="button"
                onClick={() => setIsCollapsed(true)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white/80 transition-colors hover:bg-white/15 hover:text-white"
                title="Collapse Sidebar"
                aria-label="Collapse Sidebar"
              >
                <PanelLeft className="h-5 w-5" />
              </button>
            </>
          )}
        </div>

        {/* Navigation Items: right boundary flush to edge so active tab seamlessly merges into main */}
        {/*
          Item groups are flex columns (not space-y blocks) so <button> rows
          (Theme, Log Out) stretch to full width like <Link> rows do. In
          normal block flow a button only grows to fit its content, which
          made their hover shades shorter than Profile's / My Listings'.
        */}
        {/*
          Scrolls when the window is shorter than the rows (#368). The
          sidebar needs about 583px for the renter's rows; on a shorter
          window (a laptop at 125% scaling, a phone turned sideways) Log Out
          used to sit below the screen with no way to reach it, because the
          dashboard shell is h-dvh + overflow-hidden.
            - min-h-0: lets the nav shrink below its rows' height inside the
              flex-col <aside>, so overflow-y-auto has something to scroll.
            - -mr-[2px] pr-[2px]: the active tab is 2px wider than the nav
              (-mr-[2px] on it) so it overlaps <main> and no seam shows. A
              scrolling box clips whatever is past its padding box, so the
              nav reaches 2px into <main> and the tab's extra 2px land in
              that padding. The content box, and so every row, stays put.
            - overflow-x-hidden: overflow-y-auto makes x clip anyway; this
              just says so, and stops sideways scrolling.
            - No visible scrollbar (like ProfileSetupModal): on Windows it
              takes ~10px of width, which would pull the active tab away
              from <main>. The half-cut row at the bottom shows there's more,
              and the mouse wheel, touchpad, touch and Tab all scroll it.
        */}
        <nav className="-mr-[2px] flex min-h-0 flex-1 [scrollbar-width:none] flex-col justify-between overflow-x-hidden overflow-y-auto pt-5 pr-[2px] pb-5 pl-3.5 [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          <div className="flex flex-col gap-1.5">
            {topItems.map((item, index) =>
              renderDesktopItem(item, index, isCollapsed),
            )}
          </div>

          <div className="mt-auto flex shrink-0 flex-col gap-1.5 pt-3">
            {/* Left-anchored like the rows below, so it doesn't jump on toggle */}
            <div
              className={`mr-5 border-t border-white/15 pb-1.5 ${
                isCollapsed ? "ml-1.5" : ""
              }`}
            />

            {bottomNavItems.map((item, index) =>
              renderDesktopItem(item, index + topItems.length, isCollapsed),
            )}

            {renderDesktopThemeToggle(isCollapsed)}

            {dangerBottomItems.map((item, index) =>
              renderDesktopItem(
                item,
                index + topItems.length + bottomNavItems.length + 1,
                isCollapsed,
              ),
            )}
          </div>
        </nav>
      </aside>
    </>
  );
}
