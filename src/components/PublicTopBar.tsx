import Link from "next/link";
import { Home } from "lucide-react";
import HeaderAuthButtons from "@/components/HeaderAuthButtons";

interface PublicTopBarProps {
  /** Whether someone is signed in: Log In / Sign Up for guests, Log Out otherwise. */
  isAuthenticated: boolean;
  /** Their dashboard, for My Dashboard, or null (a guest, or no usable role). */
  dashboardPath: string | null;
}

/**
 * The top bar of the public pages, /listings and /listings/<id> (#86,
 * #333): the Abangers logo on the left; Home and Log In / Sign Up
 * (guests) or My Dashboard / Log Out (signed in) on the right.
 */
export default function PublicTopBar({
  isAuthenticated,
  dashboardPath,
}: PublicTopBarProps) {
  return (
    <header className="sticky top-0 z-30 shrink-0 border-b border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-1.5 px-3 sm:gap-3 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-1.5 transition-opacity hover:opacity-90 sm:gap-2.5"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-purple-600 text-white shadow-xs">
            <Home className="h-5 w-5" />
          </div>
          <span className="text-base font-bold tracking-tight text-zinc-950 sm:text-lg dark:text-zinc-50">
            Abangers
          </span>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-3">
          <Link
            href="/"
            className="rounded-xl px-2 py-1.5 text-xs font-medium whitespace-nowrap text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 sm:px-3.5 sm:py-2 sm:text-sm dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
          >
            Home
          </Link>
          <HeaderAuthButtons
            isAuthenticated={isAuthenticated}
            dashboardPath={dashboardPath}
          />
        </nav>
      </div>
    </header>
  );
}
