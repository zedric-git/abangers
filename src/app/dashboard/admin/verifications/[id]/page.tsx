import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowLeft, Check, ImageOff } from "lucide-react";
import VerificationReviewActions from "@/components/VerificationReviewActions";
import VerificationReviewPhotos from "@/components/VerificationReviewPhotos";
import {
  SIGNED_LINK_SECONDS,
  loadSubmissionForReview,
} from "@/lib/auth/review-verification";
import {
  ADMIN_VERIFICATIONS_PATH,
  PHOTOS_LOAD_ERROR,
  REVIEW_LOAD_ERROR,
  WHAT_TO_CHECK,
  formatMobileNumber,
  formatSubmittedAt,
  idTypeLabel,
  listPathWithNotice,
  signedLinksNote,
  socialLinksOf,
} from "@/lib/admin-review-view";
import { createClient } from "@/lib/supabase/server";

/**
 * One landlord verification, for the admin to review (S2-11.2, #256): the
 * landlord's profile, the ID photos and selfie through short-lived signed
 * links, and Approve / Reject.
 *
 * A submission that isn't there (deleted, a bad id) or isn't pending any
 * more sends the admin back to the list with a note, instead of a 404
 * (#244). The proxy only lets admins in (src/lib/auth/route-guard.ts).
 */
export default async function ReviewVerificationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // The proxy already sends signed-out users home; this is for a session
  // that ends between the two.
  if (!user) {
    redirect("/");
  }

  const data = await loadSubmissionForReview(supabase, id);

  if (data.kind === "missing" || data.kind === "reviewed") {
    redirect(listPathWithNotice("already-reviewed"));
  }

  const backLink = (
    <Link
      href={ADMIN_VERIFICATIONS_PATH}
      className="text-muted-foreground hover:text-foreground focus-visible:outline-ring mb-3.5 inline-flex items-center gap-[7px] text-[0.83rem] font-[690] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      All verification requests
    </Link>
  );

  // The read failed: it may well be there, so don't say it isn't.
  if (data.kind === "failed") {
    return (
      <div className="min-w-0">
        {backLink}
        <div
          role="alert"
          className="border-divider-strong bg-error-bg text-error-text flex items-start gap-2.5 rounded-sm border px-4 py-3.5 text-sm"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{REVIEW_LOAD_ERROR}</p>
        </div>
      </div>
    );
  }

  const { submission, photos } = data;
  const { landlord } = submission;
  const mobileNumber = formatMobileNumber(landlord.contactNumber);
  const socialLinks = socialLinksOf(landlord);
  const landlordDisplayName = landlord.fullName ?? "No name on their profile";

  return (
    <div className="min-w-0">
      {backLink}

      {/* Page Header */}
      <header className="mb-[18px] flex flex-wrap items-end justify-between gap-4 max-[720px]:mb-[15px]">
        <div>
          <h1 className="text-[2.05rem] leading-[1.13] font-[760] tracking-[-0.03em] max-[720px]:text-[1.89rem]">
            Review verification
          </h1>
          <p className="text-muted-foreground mt-[7px] text-[0.9rem] max-[720px]:text-[0.85rem]">
            {landlordDisplayName} · {idTypeLabel(submission.idType)}
          </p>
        </div>
        <span className="text-warn text-[0.79rem] font-[670]">
          Pending review
        </span>
      </header>

      <div className="grid items-start gap-4 max-[720px]:gap-3 min-[721px]:grid-cols-[minmax(0,2.2fr)_minmax(236px,1fr)]">
        {/* The photos */}
        <section
          aria-labelledby="photos-heading"
          className="border-divider bg-surface overflow-hidden rounded-sm border"
        >
          <header className="border-divider-strong flex min-h-14 items-center justify-between gap-2.5 border-b px-[15px] py-2.5">
            <div>
              <h2
                id="photos-heading"
                className="text-[1.06rem] leading-tight font-bold tracking-[-0.012em]"
              >
                ID and selfie
              </h2>
              <p className="text-muted-foreground mt-1 text-[0.77rem]">
                Select a photo to open full size in a new tab.
              </p>
            </div>
          </header>
          <div className="p-3.5 max-[720px]:p-2.5">
            {photos ? (
              <VerificationReviewPhotos
                photos={photos}
                idType={submission.idType}
                landlordName={landlord.fullName}
                note={signedLinksNote(SIGNED_LINK_SECONDS)}
              />
            ) : (
              <div
                role="alert"
                className="border-divider-strong bg-error-bg text-error-text flex items-start gap-2.5 rounded-sm border px-3.5 py-3 text-sm"
              >
                <ImageOff
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <p>{PHOTOS_LOAD_ERROR}</p>
              </div>
            )}
          </div>
        </section>

        <div className="grid gap-3">
          {/* The landlord's profile */}
          <section
            aria-labelledby="landlord-heading"
            className="border-divider bg-surface overflow-hidden rounded-sm border"
          >
            <header className="border-divider-strong border-b px-[15px] py-2.5">
              <h2
                id="landlord-heading"
                className="text-[1.06rem] leading-tight font-bold tracking-[-0.012em]"
              >
                Landlord profile
              </h2>
            </header>

            <dl className="grid gap-2.5 px-[15px] py-[13px]">
              <div>
                <dt className="text-muted-foreground mb-0.5 text-[0.73rem]">
                  Name on profile
                </dt>
                <dd className="text-[0.84rem] font-[620] wrap-anywhere">
                  {landlordDisplayName}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground mb-0.5 text-[0.73rem]">
                  Email
                </dt>
                <dd className="text-[0.84rem] font-[620] wrap-anywhere">
                  {landlord.email ?? "No email on their profile"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground mb-0.5 text-[0.73rem]">
                  Mobile number
                </dt>
                <dd className="text-[0.84rem] font-[620] tabular-nums">
                  {mobileNumber ?? "No mobile number on their profile"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground mb-0.5 text-[0.73rem]">
                  Submitted (PHT)
                </dt>
                <dd className="text-[0.84rem] font-[620] tabular-nums">
                  <time dateTime={submission.submittedAt}>
                    {formatSubmittedAt(submission.submittedAt)}
                  </time>
                </dd>
              </div>
              {socialLinks.map((link) => (
                <div key={link.label}>
                  <dt className="text-muted-foreground mb-0.5 text-[0.73rem]">
                    {link.label}
                  </dt>
                  <dd className="text-[0.84rem] font-[620] wrap-anywhere">
                    {link.href ? (
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent-foreground underline underline-offset-2 hover:opacity-85"
                      >
                        {link.text}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    ) : (
                      link.text
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* What to check, then the decision */}
          <section
            aria-labelledby="decision-heading"
            className="border-divider bg-surface overflow-hidden rounded-sm border"
          >
            <header className="border-divider-strong border-b px-[15px] py-2.5">
              <h2
                id="decision-heading"
                className="text-[1.06rem] leading-tight font-bold tracking-[-0.012em]"
              >
                What to check
              </h2>
            </header>
            <ul className="text-muted-foreground grid gap-[7px] px-[15px] py-[13px] text-[0.79rem]">
              {WHAT_TO_CHECK.map((check) => (
                <li key={check} className="flex gap-[7px]">
                  <Check
                    className="text-accent-foreground mt-0.5 size-[15px] shrink-0"
                    aria-hidden="true"
                  />
                  <span>{check}</span>
                </li>
              ))}
            </ul>

            <footer className="border-divider border-t px-[15px] py-2.5">
              <VerificationReviewActions
                submissionId={submission.id}
                landlordName={landlord.fullName}
                canApprove={photos !== null}
              />
            </footer>
          </section>
        </div>
      </div>
    </div>
  );
}
