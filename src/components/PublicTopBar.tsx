import Link from "next/link";
import HeaderAuthButtons from "@/components/HeaderAuthButtons";
import SiteBrand from "@/components/SiteBrand";
import ThemeToggle from "@/components/ThemeToggle";

interface PublicTopBarProps {
  isAuthenticated: boolean;
  dashboardPath: string | null;
}

export default function PublicTopBar({
  isAuthenticated,
  dashboardPath,
}: PublicTopBarProps) {
  return (
    <>
      <a
        href="#public-content"
        className="focus:bg-primary focus:text-primary-foreground sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <header className="border-divider bg-surface text-foreground sticky top-0 z-30 shrink-0 border-b">
        <div className="public-frame flex min-h-16 items-center justify-between gap-2">
          <SiteBrand className="gap-1.5 text-base sm:gap-2.5 sm:text-lg" />
          <nav
            aria-label="Public navigation"
            className="flex items-center gap-1 sm:gap-2"
          >
            <Link
              href="/"
              className="public-header-button hidden sm:inline-flex"
            >
              Home
            </Link>
            <HeaderAuthButtons
              isAuthenticated={isAuthenticated}
              dashboardPath={dashboardPath}
            />
            <ThemeToggle className="size-9 [@media(pointer:coarse)]:size-10" />
          </nav>
        </div>
      </header>
    </>
  );
}
