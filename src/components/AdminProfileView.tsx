import { AlertCircle } from "lucide-react";
import { formatJoinedAt } from "@/lib/admin-users";

/** The signed-in admin's own account, as the Profile page shows it. */
export interface AdminProfile {
  /** The name on their profile, or null if it's empty. */
  name: string | null;
  email: string | null;
  /** When the account was made (profiles.created_at). */
  createdAt: string;
}

interface AdminProfileViewProps {
  /** null if their profile couldn't be read. */
  profile: AdminProfile | null;
}

// "AA" for "Abangers Admin": the first letters of the first two words.
function initialsOf(name: string | null): string {
  if (!name) return "A";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}

/**
 * The admin's Profile page (#310): the signed-in admin's own name and
 * email. It showed a made-up name and email before, a Save button that
 * saved nothing, and a security card claiming two-factor sign-in and an
 * audit log, neither of which exists (#294).
 *
 * Read only, so a Server Component. Admin accounts are made in SQL, not in
 * the app (0014, AGENTS.md "Database").
 */
export default function AdminProfileView({ profile }: AdminProfileViewProps) {
  return (
    <div className="w-full max-w-3xl space-y-8">
      {/* Header */}
      <div>
        <div className="flex items-center gap-1.5 text-xs font-medium">
          <span className="text-zinc-400 dark:text-zinc-500">Admin</span>
          <span className="text-zinc-400 dark:text-zinc-500">/</span>
          <span className="font-semibold text-purple-600 dark:text-purple-400">
            Profile
          </span>
        </div>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          Admin Profile
        </h1>
      </div>

      {profile === null ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>
            We couldn&apos;t load your profile. Refresh the page to try again.
          </p>
        </div>
      ) : (
        <div className="rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center gap-4 border-b border-zinc-100 pb-6 dark:border-zinc-800">
            <div
              aria-hidden="true"
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-purple-600 text-xl font-bold text-white shadow-md"
            >
              {initialsOf(profile.name)}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
                  {profile.name ?? "No name yet"}
                </h2>
                <span className="rounded-full bg-purple-500/10 px-2.5 py-0.5 text-[10px] font-bold text-purple-600 dark:text-purple-400">
                  Administrator
                </span>
              </div>
              <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                {profile.email ?? "No email"}
              </p>
            </div>
          </div>

          <dl className="mt-6 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Full name
              </dt>
              <dd className="mt-1 font-medium text-zinc-900 dark:text-zinc-100">
                {profile.name ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Email address
              </dt>
              <dd className="mt-1 font-medium break-all text-zinc-900 dark:text-zinc-100">
                {profile.email ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Role
              </dt>
              <dd className="mt-1 font-medium text-zinc-900 dark:text-zinc-100">
                Administrator
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Account created
              </dt>
              <dd className="mt-1 font-medium text-zinc-900 dark:text-zinc-100">
                {formatJoinedAt(profile.createdAt)}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}
