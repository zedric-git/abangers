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
    <div className="max-w-[950px] min-w-0">
      <h1 className="sr-only">Admin Profile</h1>

      {profile === null ? (
        <div
          role="alert"
          className="border-divider-strong bg-error-bg text-error-text flex items-start gap-2.5 rounded-sm border px-4 py-3.5 text-sm"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            We couldn&apos;t load your profile. Refresh the page to try again.
          </p>
        </div>
      ) : (
        <section
          aria-labelledby="account-details"
          className="border-divider bg-surface max-w-[560px] overflow-hidden rounded-sm border"
        >
          <header className="border-divider flex items-center gap-3 border-b px-[17px] py-[15px]">
            <span
              aria-hidden="true"
              className="bg-accent text-accent-foreground inline-grid size-[42px] shrink-0 place-items-center rounded-sm text-[0.9rem] font-[740]"
            >
              {initialsOf(profile.name)}
            </span>
            <div className="min-w-0">
              <h2
                id="account-details"
                className="text-[1.05rem] leading-tight font-bold tracking-[-0.012em]"
              >
                Account details
              </h2>
              <p className="text-muted-foreground mt-[3px] text-[0.8rem]">
                Administrator
              </p>
            </div>
          </header>

          <dl className="divide-divider divide-y">
            <div className="flex flex-wrap items-center justify-between gap-2 px-[17px] py-3">
              <dt className="text-muted-foreground text-[0.84rem]">
                Display name
              </dt>
              <dd className="text-[0.84rem] font-[620] wrap-anywhere">
                {profile.name ?? "—"}
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-[17px] py-3">
              <dt className="text-muted-foreground text-[0.84rem]">
                Email address
              </dt>
              <dd className="text-[0.84rem] font-[620] break-all">
                {profile.email ?? "—"}
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-[17px] py-3">
              <dt className="text-muted-foreground text-[0.84rem]">Role</dt>
              <dd className="text-good text-[0.79rem] font-[670]">
                Administrator
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-[17px] py-3">
              <dt className="text-muted-foreground text-[0.84rem]">
                Account created
              </dt>
              <dd className="text-[0.84rem] font-[620] tabular-nums">
                {formatJoinedAt(profile.createdAt)}
              </dd>
            </div>
          </dl>
        </section>
      )}
    </div>
  );
}
