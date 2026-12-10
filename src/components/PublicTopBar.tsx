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
        className="focus:bg-primary focus:text-primary-foreground sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-xl focus:px-[13px] focus:py-[9px]"
      >
        Skip to content
      </a>
      <header className="surface-glass-bar border-divider text-foreground sticky top-0 z-30 shrink-0 border-b">
        <div className="public-frame flex min-h-16 items-center justify-between gap-3 max-[639px]:min-h-[61px] max-[639px]:gap-1.5">
          <SiteBrand />
          <nav
            aria-label="Public navigation"
            className="flex items-center justify-end gap-[9px] max-[639px]:gap-[5px]"
          >
            <Link href="/" className="public-header-button max-[420px]:hidden">
              Home
            </Link>
            <HeaderAuthButtons
              isAuthenticated={isAuthenticated}
              dashboardPath={dashboardPath}
            />
            <ThemeToggle className="h-[41px] w-10 max-[639px]:size-11" />
          </nav>
        </div>
      </header>
    </>
  );
}
