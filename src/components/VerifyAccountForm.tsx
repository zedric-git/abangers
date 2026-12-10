"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Loader2,
  Lock,
  Pencil,
  Send,
  ShieldCheck,
} from "lucide-react";
import IdPhotoPicker from "@/components/IdPhotoPicker";
import PhotoPreview from "@/components/PhotoPreview";
import SelfieCamera from "@/components/SelfieCamera";
import VerificationStatusCard, {
  VERIFICATION_STATUS_HEADING_ID,
} from "@/components/VerificationStatusCard";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { submitVerification } from "@/lib/auth/submit-verification";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import {
  ID_TYPES,
  ID_TYPE_LABELS,
  idTypeSchema,
  needsBackPhoto,
  verificationSubmissionSchema,
  type VerificationSubmissionInput,
} from "@/lib/validations/verification";
import {
  afterSubmitView,
  idPhotoLabels,
  PROFILE_PATH,
  VERIFY_ACCOUNT_INTRO,
  type AfterSubmitView,
  type VerificationStatusView,
} from "@/lib/verify-account";

interface VerifyAccountFormProps {
  /** The signed-in landlord's id: their photos go in this folder. */
  landlordId: string;
  /**
   * Their name on the Profile page, for the hint under the ID type. null
   * if it's empty or couldn't be read.
   */
  profileName: string | null;
  /**
   * Why the admin rejected their last verification, shown above the form
   * so they can fix it (#205). null if it wasn't rejected (or couldn't be
   * read).
   */
  rejectionReason: string | null;
  /**
   * When true, renders in compact/embedded mode inside a unified card for
   * the Profile page.
   */
  compact?: boolean;
}

type Step = "form" | "review";

/** The heading of each step: the focus moves there when the step changes. */
const STEP_HEADING_IDS: Record<Step, string> = {
  form: "verify-account-id-heading",
  review: "verify-account-review-heading",
};

// The consent the landlord gives (#203's plan, approved by the PM).
const CONSENT_TEXT =
  "I agree that Abangers may use the photos of my ID and my selfie to verify my identity.";
const PRIVACY_NOTE =
  "They're stored privately. Only you and the Abangers admins who review your verification can see them.";

/** For anything submitVerification doesn't expect (it never throws on purpose). */
const UNEXPECTED_ERROR =
  "Something went wrong while sending your verification. Please try again.";

const CARD = "border-divider bg-surface rounded-xl border p-5 sm:p-7";
const CARD_TITLE = "text-base font-bold outline-none";
const CARD_TEXT = "text-muted-foreground mt-1 text-[13px]";
const FIELD_ERROR = "text-danger mt-1 text-xs font-medium";
const SECONDARY_BUTTON =
  "border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center gap-2 rounded-lg border px-3.5 text-[0.82rem] font-bold transition-colors focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-11";
const PRIMARY_BUTTON =
  "border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 text-[0.82rem] font-bold transition-colors focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-11";

/**
 * The Verify account form (S1-15.5, #203): the landlord chooses their ID
 * type, adds photos of the ID, takes a selfie and ticks the consent box
 * (step 1), then checks everything and sends it (step 2).
 *
 * - Validation: verificationSubmissionSchema (#204), through zodResolver.
 * - Photos: IdPhotoPicker for the ID, SelfieCamera (#202) for the selfie.
 *   Both hand over compressed Files, and nothing is uploaded until Submit:
 *   uploaded files can't be deleted (0009).
 * - Submit: submitVerification() (#204), in the browser, so the photos go
 *   straight to Supabase Storage (a server action is capped at 1 MB).
 *   Then the "being reviewed" card, and router.refresh() renders the page
 *   on the server again.
 */
export default function VerifyAccountForm({
  landlordId,
  profileName,
  rejectionReason,
  compact = false,
}: VerifyAccountFormProps) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("form");
  const [submitting, setSubmitting] = useState(false);
  // Stops a double click from sending two submissions: the button is only
  // disabled once React has re-rendered.
  const sendingRef = useRef(false);
  // Why the last Submit didn't work, shown next to the buttons.
  const [submitError, setSubmitError] = useState<string | null>(null);
  // The card shown once Submit has worked (or it turned out to be sent
  // already).
  const [sentStatus, setSentStatus] = useState<VerificationStatusView | null>(
    null,
  );

  const {
    register,
    control,
    handleSubmit,
    setValue,
    trigger,
    formState: { errors, isSubmitted },
  } = useForm({
    resolver: zodResolver(verificationSubmissionSchema),
    // Everything else starts empty.
    defaultValues: { consent: false },
  });

  const idType = useWatch({ control, name: "id_type" });
  const idFront = useWatch({ control, name: "id_front" });
  const idBack = useWatch({ control, name: "id_back" });
  const selfie = useWatch({ control, name: "selfie" });
  const labels = idPhotoLabels(idType);
  // null for a passport, which only needs its photo page.
  const backLabel = labels.back;

  /** Switches steps, starting the new one at the top of the page. */
  function showStep(next: Step) {
    // Puts the new step on the page right away, so the scroll and the
    // focus below happen on it (see LandlordListingForm's showStep).
    flushSync(() => setStep(next));
    if (compact) {
      const main = document.querySelector("main");
      const target = document.getElementById("verify-account");
      if (main && target) {
        const mainRect = main.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        main.scrollTo({
          top: main.scrollTop + (targetRect.top - mainRect.top) - 20,
          behavior: "smooth",
        });
      }
      if (
        typeof window !== "undefined" &&
        (window.scrollY > 0 || window.scrollX > 0)
      ) {
        window.scrollTo(0, 0);
      }
    } else {
      // The landlord dashboard scrolls inside its <main>, not the window.
      document.querySelector("main")?.scrollTo({ top: 0, behavior: "instant" });
    }
    // For keyboards and screen readers: the step's heading, not the
    // button that was clicked (it's gone).
    document
      .getElementById(STEP_HEADING_IDS[next])
      ?.focus({ preventScroll: true });
  }

  async function send(values: VerificationSubmissionInput) {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    let next: AfterSubmitView;
    try {
      next = afterSubmitView(
        await submitVerification(createClient(), landlordId, values),
      );
    } catch (sendError) {
      // submitVerification answers with a reason for everything it
      // expects. This is anything else, e.g. a page that isn't https or
      // localhost has no crypto.randomUUID().
      console.error("Couldn't send the verification:", sendError);
      next = { show: "error", message: UNEXPECTED_ERROR };
    }

    if (next.show === "status") {
      flushSync(() => setSentStatus(next.status));
      if (compact) {
        const main = document.querySelector("main");
        const target = document.getElementById("verify-account");
        if (main && target) {
          const mainRect = main.getBoundingClientRect();
          const targetRect = target.getBoundingClientRect();
          main.scrollTo({
            top: main.scrollTop + (targetRect.top - mainRect.top) - 20,
            behavior: "smooth",
          });
        }
        if (
          typeof window !== "undefined" &&
          (window.scrollY > 0 || window.scrollX > 0)
        ) {
          window.scrollTo(0, 0);
        }
      } else {
        document
          .querySelector("main")
          ?.scrollTo({ top: 0, behavior: "instant" });
      }
      document
        .getElementById(VERIFICATION_STATUS_HEADING_ID)
        ?.focus({ preventScroll: true });
      // Renders the page on the server again: it now shows this card
      // itself, and anything else on the page that shows the status.
      router.refresh();
      return;
    }

    sendingRef.current = false;
    setSubmitting(false);
    setSubmitError(next.message);
  }

  if (sentStatus) {
    return <VerificationStatusCard status={sentStatus} />;
  }

  const stepsNav = (
    <ol
      aria-label="Verification steps"
      className="border-divider mb-5 flex flex-wrap gap-x-5 gap-y-2.5 border-b pb-3.5"
    >
      <li>
        <button
          type="button"
          onClick={() => showStep("form")}
          disabled={submitting}
          aria-current={step === "form" ? "step" : undefined}
          className={`flex cursor-pointer items-center gap-2 text-[13px] disabled:cursor-not-allowed ${
            step === "form"
              ? "text-foreground font-bold"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span
            className={`grid size-[22px] place-items-center rounded-full border text-xs ${
              step === "form"
                ? "border-primary bg-primary text-primary-foreground font-bold"
                : "border-divider"
            }`}
          >
            1
          </span>
          <span>ID and selfie</span>
        </button>
      </li>
      <li>
        <button
          type="button"
          onClick={handleSubmit(() => showStep("review"))}
          disabled={submitting}
          aria-current={step === "review" ? "step" : undefined}
          className={`flex cursor-pointer items-center gap-2 text-[13px] disabled:cursor-not-allowed ${
            step === "review"
              ? "text-foreground font-bold"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span
            className={`grid size-[22px] place-items-center rounded-full border text-xs ${
              step === "review"
                ? "border-primary bg-primary text-primary-foreground font-bold"
                : "border-divider"
            }`}
          >
            2
          </span>
          <span>Review and submit</span>
        </button>
      </li>
    </ol>
  );

  const compactHeader = (
    <div className="mb-4 space-y-2">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="bg-primary text-primary-foreground inline-grid size-[42px] shrink-0 place-items-center rounded-[10px]"
        >
          <ShieldCheck className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-[20px] font-bold">Identity verification</h2>
          <p className="text-muted-foreground mt-0.5 text-[13px]">
            {VERIFY_ACCOUNT_INTRO}
          </p>
        </div>
      </div>
      {stepsNav}
    </div>
  );

  const reviewContent = (
    <div className="space-y-6">
      <section
        aria-labelledby={STEP_HEADING_IDS.review}
        className={compact ? "space-y-4" : CARD}
      >
        <h2 id={STEP_HEADING_IDS.review} tabIndex={-1} className={CARD_TITLE}>
          Review and submit
        </h2>
        <p className={CARD_TEXT}>
          Check that every photo is clear and that the text on your ID is
          readable. Once it&apos;s sent, you can&apos;t change or withdraw it.
        </p>

        <dl className="mt-6 space-y-6">
          <div>
            <dt className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Type of ID
            </dt>
            <dd className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-100">
              {idType ? ID_TYPE_LABELS[idType] : null}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Photos of your ID
            </dt>
            <dd className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {idFront && (
                <ReviewPhoto photo={idFront} label={labels.front} shape="id" />
              )}
              {backLabel && idBack && (
                <ReviewPhoto photo={idBack} label={backLabel} shape="id" />
              )}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Selfie
            </dt>
            <dd className="mt-2 max-w-60">
              {selfie && (
                <ReviewPhoto
                  photo={selfie}
                  label="Your selfie"
                  shape="selfie"
                />
              )}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Consent
            </dt>
            <dd className="mt-1 flex items-start gap-2 text-sm text-zinc-700 dark:text-zinc-300">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-purple-600 dark:text-purple-400" />
              {CONSENT_TEXT}
            </dd>
          </div>
        </dl>
      </section>

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-600 dark:border-red-900/30 dark:bg-red-950/30 dark:text-red-400"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {submitError}
        </div>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
        <button
          type="button"
          onClick={() => showStep("form")}
          disabled={submitting}
          className={SECONDARY_BUTTON}
        >
          <Pencil className="h-4 w-4" />
          Edit
        </button>
        <button
          type="button"
          // Checks the form again, then sends it. If it somehow isn't
          // valid any more, back to step 1, where the messages are.
          // handleSubmit is called on the click, not while rendering:
          // the react-hooks/refs lint rule doesn't allow passing send
          // (it reads sendingRef) to a function during render.
          onClick={(event) => handleSubmit(send, () => showStep("form"))(event)}
          disabled={submitting}
          className={PRIMARY_BUTTON}
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Sending your photos…
            </>
          ) : (
            <>
              <Send className="h-4 w-4" />
              Submit for review
            </>
          )}
        </button>
      </div>
      {submitting && (
        <p
          aria-live="polite"
          className="text-xs text-zinc-500 sm:text-right dark:text-zinc-400"
        >
          Sending your photos. This can take a minute on mobile data: keep this
          page open.
        </p>
      )}
    </div>
  );

  const sectionClass = compact ? "space-y-4" : CARD;

  const formContent = (
    <form
      onSubmit={handleSubmit(() => showStep("review"))}
      noValidate
      className="space-y-6"
    >
      {/* After a rejection: the admin's reason, so they can fix it (#205) */}
      {rejectionReason && (
        <div
          role="status"
          className="bg-warn-bg text-warn rounded-[7px] px-3.5 py-3 text-[13px]"
        >
          <p className="font-bold">Your last verification needed changes</p>
          <p className="mt-1 wrap-break-word">
            <span className="font-semibold">Reason:</span> {rejectionReason}
          </p>
          <p className="mt-1 opacity-90">
            Fix this before you submit a new verification.
          </p>
        </div>
      )}

      {/* Upfront privacy & turnaround reassurance before asking for ID photos (#402) */}
      <div
        role="note"
        className="border-divider bg-accent text-accent-foreground flex items-start gap-2.5 rounded-xl border px-4 py-3 text-[13px]"
      >
        <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="font-semibold">
            Private &amp; admin-only — never shown to renters
          </p>
          <p className="text-muted-foreground leading-relaxed">
            Your ID photos and selfie stay in private storage and are viewed
            only by Abangers admins to verify your account. Most submissions are
            reviewed within 24–48 hours.
          </p>
        </div>
      </div>

      {/* 1. The type of ID */}
      <section aria-labelledby={STEP_HEADING_IDS.form} className={sectionClass}>
        <h2 id={STEP_HEADING_IDS.form} tabIndex={-1} className={CARD_TITLE}>
          1. Your ID
        </h2>
        <p className={CARD_TEXT}>
          Use a valid government ID with your photo and full name. It must not
          be expired.
        </p>

        <div className="mt-6 max-w-md">
          <label
            htmlFor="id-type"
            className="mb-1.5 block text-xs font-semibold text-zinc-600 dark:text-zinc-400"
          >
            Type of ID <span className="text-red-500">*</span>
          </label>
          <Controller
            control={control}
            name="id_type"
            render={({ field, fieldState }) => (
              <Select
                value={field.value || undefined}
                onValueChange={(value) => {
                  field.onChange(value);
                  const chosen = idTypeSchema.safeParse(value);
                  if (chosen.success && !needsBackPhoto(chosen.data)) {
                    setValue("id_back", undefined);
                  }
                  if (isSubmitted) {
                    void trigger("id_back");
                  }
                }}
              >
                <SelectTrigger
                  id="id-type"
                  ref={field.ref}
                  aria-invalid={fieldState.error ? true : undefined}
                  aria-describedby={
                    fieldState.error
                      ? "id-type-error id-type-hint"
                      : "id-type-hint"
                  }
                  className={cn(
                    "h-11 w-full rounded-xl border border-zinc-200 bg-zinc-100/70 px-4 text-sm font-medium text-zinc-900 transition-colors focus:border-purple-600 focus:bg-zinc-100 focus:ring-1 focus:ring-purple-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-100 dark:focus:border-purple-500 [&_svg]:text-zinc-400 [&_svg]:opacity-100 dark:[&_svg]:text-zinc-500",
                    !field.value &&
                      "data-[placeholder]:text-zinc-400 dark:data-[placeholder]:text-zinc-500",
                  )}
                >
                  <SelectValue placeholder="Choose your ID" />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="w-[var(--radix-select-trigger-width)] rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
                >
                  {ID_TYPES.map((type) => (
                    <SelectItem
                      key={type}
                      value={type}
                      className="cursor-pointer rounded-xl py-2.5 pr-8 pl-3 text-sm font-medium text-zinc-700 transition-colors focus:bg-zinc-100 focus:text-zinc-900 data-[state=checked]:bg-purple-50 data-[state=checked]:font-semibold data-[state=checked]:text-purple-700 dark:text-zinc-200 dark:focus:bg-zinc-800 dark:focus:text-zinc-50 dark:data-[state=checked]:bg-purple-950/40 dark:data-[state=checked]:text-purple-300 [&_svg]:text-purple-600 dark:[&_svg]:text-purple-400"
                    >
                      {ID_TYPE_LABELS[type]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {errors.id_type && (
            <p id="id-type-error" className={FIELD_ERROR}>
              {errors.id_type.message}
            </p>
          )}
        </div>

        {/* The admin checks the ID's name against the profile's, and
            the name is locked once verified (0008's trigger). */}
        <p
          id="id-type-hint"
          className="bg-accent text-accent-foreground mt-3 rounded-lg px-3.5 py-2.5 text-xs"
        >
          The name on your ID must match your profile name
          {profileName ? (
            <>
              , <strong className="font-semibold">{profileName}</strong>
            </>
          ) : null}
          . If it doesn&apos;t, change it on your{" "}
          {compact ? (
            <button
              type="button"
              onClick={() => {
                const main = document.querySelector("main");
                const el = document.getElementById("full-name");
                if (main && el) {
                  const mainRect = main.getBoundingClientRect();
                  const elRect = el.getBoundingClientRect();
                  main.scrollTo({
                    top: main.scrollTop + (elRect.top - mainRect.top) - 20,
                    behavior: "smooth",
                  });
                }
                el?.focus();
                if (
                  typeof window !== "undefined" &&
                  (window.scrollY > 0 || window.scrollX > 0)
                ) {
                  window.scrollTo(0, 0);
                }
              }}
              className="cursor-pointer font-semibold underline underline-offset-2"
            >
              profile above
            </button>
          ) : (
            <Link
              href={PROFILE_PATH}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline underline-offset-2"
            >
              Profile page
              <span className="sr-only"> (opens in a new tab)</span>
            </Link>
          )}{" "}
          first: it can&apos;t be changed once you&apos;re verified.
        </p>
      </section>

      {compact && <hr className="border-zinc-100 dark:border-zinc-800" />}

      {/* 2. Photos of the ID */}
      <section
        aria-labelledby="verify-account-photos-heading"
        className={sectionClass}
      >
        <h2 id="verify-account-photos-heading" className={CARD_TITLE}>
          2. Photos of your ID
        </h2>
        <ul className={`${CARD_TEXT} list-inside list-disc space-y-0.5`}>
          <li>Fit the whole ID in the photo, on a plain surface.</li>
          <li>Use good light, with no glare on the ID.</li>
          <li>Make sure all the text is sharp and readable.</li>
        </ul>

        <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
          <Controller
            control={control}
            name="id_front"
            render={({ field, fieldState }) => (
              <IdPhotoPicker
                id="id-front"
                label={labels.front}
                fileName="id-front.jpg"
                value={field.value ?? null}
                onChange={field.onChange}
                error={fieldState.error?.message}
                buttonRef={field.ref}
              />
            )}
          />
          {/* Not for a passport: it only needs its photo page. */}
          {backLabel && (
            <Controller
              control={control}
              name="id_back"
              render={({ field, fieldState }) => (
                <IdPhotoPicker
                  id="id-back"
                  label={backLabel}
                  fileName="id-back.jpg"
                  value={field.value ?? null}
                  onChange={field.onChange}
                  error={fieldState.error?.message}
                  buttonRef={field.ref}
                />
              )}
            />
          )}
        </div>
      </section>

      {compact && <hr className="border-zinc-100 dark:border-zinc-800" />}

      {/* 3. The selfie */}
      <section
        aria-labelledby="verify-account-selfie-heading"
        className={sectionClass}
      >
        <h2 id="verify-account-selfie-heading" className={CARD_TITLE}>
          3. Selfie
        </h2>
        <p className={CARD_TEXT}>
          Take a photo of your face with your camera, so the admin can match it
          to your ID.
        </p>

        <div className="mt-6">
          <Controller
            control={control}
            name="selfie"
            render={({ field, fieldState }) => (
              <SelfieCamera
                value={field.value ?? null}
                onChange={field.onChange}
                error={fieldState.error?.message}
              />
            )}
          />
        </div>
      </section>

      {compact && <hr className="border-zinc-100 dark:border-zinc-800" />}

      {/* 4. Consent */}
      <section
        aria-labelledby="verify-account-consent-heading"
        className={sectionClass}
      >
        <h2 id="verify-account-consent-heading" className={CARD_TITLE}>
          4. Consent
        </h2>

        <label className="mt-4 flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            {...register("consent")}
            aria-invalid={errors.consent ? true : undefined}
            aria-describedby={
              errors.consent ? "consent-error consent-note" : "consent-note"
            }
            className="mt-0.5 h-4 w-4 shrink-0 accent-purple-700 dark:accent-purple-500"
          />
          <span className="text-sm text-zinc-800 dark:text-zinc-200">
            {CONSENT_TEXT}
          </span>
        </label>
        <p
          id="consent-note"
          className="mt-3 flex items-start gap-2 text-xs text-zinc-500 dark:text-zinc-400"
        >
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {PRIVACY_NOTE}
        </p>
        {errors.consent && (
          <p id="consent-error" className={FIELD_ERROR}>
            {errors.consent.message}
          </p>
        )}
      </section>

      <div className="flex justify-end pt-2">
        <button type="submit" className={PRIMARY_BUTTON}>
          <Eye className="h-4 w-4" />
          Review & submit
        </button>
      </div>
    </form>
  );

  if (compact) {
    return (
      <div className="border-divider bg-surface rounded-xl border p-5 sm:p-7">
        {compactHeader}
        <div>{step === "review" ? reviewContent : formContent}</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {stepsNav}
      {step === "review" ? reviewContent : formContent}
    </div>
  );
}

/** One photo on the review step, as big as the column, with its name. */
function ReviewPhoto({
  photo,
  label,
  shape,
}: {
  photo: File;
  label: string;
  /** "id": wider than tall, like an ID card. "selfie": the selfie's 3:4. */
  shape: "id" | "selfie";
}) {
  return (
    <figure>
      <div
        className={`relative w-full overflow-hidden rounded-2xl bg-zinc-900 ${
          shape === "id" ? "aspect-3/2" : "aspect-3/4"
        }`}
      >
        <PhotoPreview
          photo={photo}
          alt={label}
          sizes={shape === "id" ? "(max-width: 640px) 100vw, 420px" : "240px"}
        />
      </div>
      <figcaption className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
        {label}
      </figcaption>
    </figure>
  );
}
