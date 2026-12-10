"use client";

import { useState, useEffect } from "react";
import {
  ArrowUpRight,
  Loader2,
  Save,
  CheckCircle2,
  Clock,
  Lock,
  ShieldCheck,
} from "lucide-react";
import PhMobileNumberInput from "@/components/PhMobileNumberInput";
import VerificationBadge from "@/components/VerificationBadge";
import VerifyAccountForm from "@/components/VerifyAccountForm";
import type { LandlordStatus } from "@/lib/auth/landlord-status";
import {
  nameFieldView,
  profileSaveErrorMessage,
} from "@/lib/landlord-status-view";
import {
  toPhMobileDigits,
  toStoredPhMobileNumber,
} from "@/lib/ph-mobile-number";
import { createClient } from "@/lib/supabase/client";
import { profileSetupSchema } from "@/lib/validations/profile";
import { ID_TYPE_LABELS, type IdType } from "@/lib/validations/verification";

interface VerificationDetails {
  id_type: string;
  submitted_at: string;
  reviewed_at: string | null;
  status: string;
}

function formatVerificationDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

interface LandlordProfileFormProps {
  /**
   * Where the landlord stands, read by the page on the server (#205): the
   * badge, the banner, and whether the name is locked. null if it
   * couldn't be read.
   */
  status: LandlordStatus | null;
}

export default function LandlordProfileForm({
  status,
}: LandlordProfileFormProps) {
  const supabase = createClient();
  // Read-only once verified: 0008's trigger refuses a new name then.
  const nameField = nameFieldView(status);

  const [loadingUser, setLoadingUser] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  // The 10 digits after +63, as the field shows them ("9171234567").
  const [contactNumber, setContactNumber] = useState("");
  const [facebookUrl, setFacebookUrl] = useState("");
  const [instagramUrl, setInstagramUrl] = useState("");
  const [xUrl, setXUrl] = useState("");
  const [verificationDetails, setVerificationDetails] =
    useState<VerificationDetails | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const scrollToVerification = () => {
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
  };

  useEffect(() => {
    if (loadingUser) return;
    const checkHashAndScroll = () => {
      if (window.location.hash === "#verify-account") {
        if (
          typeof window !== "undefined" &&
          (window.scrollY > 0 || window.scrollX > 0)
        ) {
          window.scrollTo(0, 0);
        }
        setTimeout(() => {
          scrollToVerification();
        }, 100);
      }
    };

    checkHashAndScroll();
    window.addEventListener("hashchange", checkHashAndScroll);
    return () => {
      window.removeEventListener("hashchange", checkHashAndScroll);
    };
  }, [loadingUser]);

  useEffect(() => {
    async function loadProfile() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          setUserId(user.id);
          setEmail(user.email || "");

          // Load profile from Supabase. Older versions of the profile forms
          // also saved these fields in auth user metadata, so it's still
          // read as a fallback for rows that are missing them: nobody loses
          // what they typed, and the next Save puts it in profiles (#233).
          const { data: profile } = await supabase
            .from("profiles")
            .select("*")
            .eq("id", user.id)
            .single();

          if (profile) {
            setFullName(
              profile.full_name || user.user_metadata?.full_name || "",
            );
            setContactNumber(
              toPhMobileDigits(
                profile.contact_number ||
                  user.user_metadata?.contact_number ||
                  "",
              ),
            );
            setFacebookUrl(
              profile.facebook_url || user.user_metadata?.facebook_url || "",
            );
            setInstagramUrl(
              profile.instagram_url || user.user_metadata?.instagram_url || "",
            );
            setXUrl(profile.x_url || user.user_metadata?.x_url || "");
          } else {
            setFullName(user.user_metadata?.full_name || "");
            if (user.user_metadata?.contact_number)
              setContactNumber(
                toPhMobileDigits(user.user_metadata.contact_number),
              );
            if (user.user_metadata?.facebook_url)
              setFacebookUrl(user.user_metadata.facebook_url);
            if (user.user_metadata?.instagram_url)
              setInstagramUrl(user.user_metadata.instagram_url);
            if (user.user_metadata?.x_url) setXUrl(user.user_metadata.x_url);
          }

          // Load latest verification details if existing
          const { data: verifData } = await supabase
            .from("landlord_verifications")
            .select("id_type, submitted_at, reviewed_at, status")
            .eq("landlord_id", user.id)
            .order("submitted_at", { ascending: false })
            .limit(1)
            .maybeSingle();

          if (verifData) {
            setVerificationDetails(verifData);
          }
        }
      } catch (err) {
        console.error("Error loading profile:", err);
      } finally {
        setLoadingUser(false);
      }
    }

    loadProfile();
  }, [supabase]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    // What's saved (and validated) is "0" + the 10 digits: 09171234567.
    const storedContactNumber = toStoredPhMobileNumber(contactNumber);

    // Validate with Zod
    const validation = profileSetupSchema.safeParse({
      full_name: fullName,
      email: email,
      contact_number: storedContactNumber,
      facebook_url: facebookUrl.trim() || undefined,
      instagram_url: instagramUrl.trim() || undefined,
      x_url: xUrl.trim() || undefined,
    });

    if (!validation.success) {
      const firstError =
        validation.error.issues[0]?.message ||
        "Please fill in all required fields correctly.";
      setError(firstError);
      return;
    }

    if (!userId) {
      setError("User session not found. Please log in again.");
      return;
    }

    setSaving(true);

    try {
      const profileData = {
        contact_number: storedContactNumber,
        email: email,
        facebook_url: facebookUrl.trim() || null,
        instagram_url: instagramUrl.trim() || null,
        x_url: xUrl.trim() || null,
        profile_completed: true,
      };

      // Saved only to the profiles row, which is what every check reads
      // (landlordProfileSchema, the listings insert policy,
      // loadLandlordStatus). Not to auth user metadata too: that was one
      // more call that could fail half-way (#233).
      const { error: updateError } = await supabase.from("profiles").upsert({
        id: userId,
        role: "landlord",
        full_name: fullName,
        ...profileData,
      });

      if (updateError) {
        // Don't say it was saved when it wasn't. E.g. 0008's name lock,
        // when this page was opened before the landlord was verified and
        // the name was changed since (#205).
        console.error("Profile save error:", updateError);
        setError(profileSaveErrorMessage(updateError));
        return;
      }

      setSuccess("Profile updated successfully!");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to save profile changes";
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  if (loadingUser) {
    return (
      <div className="text-muted-foreground flex h-64 flex-col items-center justify-center gap-3">
        <Loader2
          className="text-accent-foreground size-6 animate-spin"
          aria-hidden="true"
        />
        <p className="text-sm">Loading profile information…</p>
      </div>
    );
  }

  const displayName = fullName.trim() || "Landlord account";
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "L";

  const verificationSummaryCopy: Record<string, string> = {
    verified: "Your government ID and selfie have been reviewed and approved.",
    pending: "Your verification documents are currently in the review queue.",
    rejected:
      status?.rejectionReason ||
      "Your last verification needed changes. Review the feedback and resubmit.",
    not_verified: "Complete identity verification to create new listings.",
  };
  const verificationKey = status?.verification ?? "not_verified";
  const inputClass =
    "border-divider bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-ring min-h-[42px] w-full rounded-[7px] border px-3 py-2 text-sm font-medium focus-visible:outline-2 pointer-coarse:text-base";
  const readOnlyInputClass =
    "border-divider bg-subtle text-muted-foreground min-h-[42px] w-full cursor-not-allowed rounded-[7px] border px-3 py-2 text-sm font-medium";

  return (
    <div className="space-y-5">
      <h1 className="sr-only">Profile</h1>

      {/* 2-Column Prototype Profile Layout */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(230px,0.36fr)]">
        {/* Left: Profile Form Panel */}
        <form
          onSubmit={handleSubmit}
          className="border-divider bg-surface rounded-xl border p-5 sm:p-7"
        >
          {/* Account Header */}
          <div className="flex items-center gap-4 pb-5">
            <span
              aria-hidden="true"
              className="bg-brand text-primary grid size-[52px] shrink-0 place-items-center rounded-xl text-base font-extrabold"
            >
              {initials}
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-[20px] leading-tight font-bold">
                {displayName}
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Landlord account
              </p>
            </div>
          </div>

          {/* Account Information */}
          <section
            aria-labelledby="profile-account-heading"
            className="border-divider border-t py-4.5"
          >
            <h3
              id="profile-account-heading"
              className="mb-2.5 text-base font-bold"
            >
              Account information
            </h3>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <label htmlFor="full-name" className="text-[13px] font-bold">
                  Full name
                </label>
                <div className="relative">
                  <input
                    id="full-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    readOnly={nameField.locked}
                    aria-describedby="full-name-hint"
                    className={
                      nameField.locked
                        ? readOnlyInputClass + " pr-9"
                        : inputClass
                    }
                  />
                  {nameField.locked && (
                    <Lock
                      aria-hidden="true"
                      className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2"
                    />
                  )}
                </div>
              </div>

              <div className="grid gap-1.5">
                <label className="text-[13px] font-bold">Email address</label>
                <input
                  type="email"
                  readOnly
                  value={email}
                  className={readOnlyInputClass}
                />
              </div>
            </div>
            <p
              id="full-name-hint"
              className="text-muted-foreground mt-2 text-[13px]"
            >
              {nameField.hint}
            </p>
          </section>

          {/* Contact Number */}
          <section
            aria-labelledby="contact-number-heading"
            className="border-divider border-t py-4.5"
          >
            <h3
              id="contact-number-heading"
              className="mb-2.5 text-base font-bold"
            >
              Contact number
            </h3>

            <div className="grid max-w-[320px] gap-1.5">
              <span className="text-[13px] font-bold">
                Philippine mobile number
              </span>
              <PhMobileNumberInput
                id="contact-number"
                aria-labelledby="contact-number-heading"
                aria-describedby="contact-number-hint"
                value={contactNumber}
                onChange={setContactNumber}
              />
            </div>
            <p
              id="contact-number-hint"
              className="text-muted-foreground mt-2 text-[13px]"
            >
              Enter the 10 digits after +63, starting with 9.
            </p>
          </section>

          {/* Social Media Accounts */}
          <section
            aria-labelledby="profile-social-heading"
            className="border-divider border-t py-4.5"
          >
            <h3
              id="profile-social-heading"
              className="mb-1 text-base font-bold"
            >
              Social media accounts
            </h3>
            <p className="text-muted-foreground mb-3.5 text-[13px]">
              Add a profile link or handle for at least one account.
            </p>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div className="grid gap-1.5">
                <label className="text-[13px] font-bold">Facebook</label>
                <input
                  type="text"
                  placeholder="Profile URL or handle"
                  value={facebookUrl}
                  onChange={(e) => setFacebookUrl(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="grid gap-1.5">
                <label className="text-[13px] font-bold">Instagram</label>
                <input
                  type="text"
                  placeholder="Profile URL or handle"
                  value={instagramUrl}
                  onChange={(e) => setInstagramUrl(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="grid gap-1.5">
                <label className="text-[13px] font-bold">X (Twitter)</label>
                <input
                  type="text"
                  placeholder="Profile URL or handle"
                  value={xUrl}
                  onChange={(e) => setXUrl(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          {/* Submit Row */}
          <div className="border-divider flex flex-wrap items-center justify-end gap-3 border-t pt-4">
            {error && (
              <p
                role="alert"
                className="text-danger mr-auto text-[13px] font-medium"
              >
                {error}
              </p>
            )}
            {success && (
              <p
                role="status"
                className="text-good mr-auto inline-flex items-center gap-1.5 text-[13px] font-medium"
              >
                <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                {success}
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 text-[0.82rem] font-bold transition-colors focus-visible:outline-2 disabled:opacity-50 pointer-coarse:min-h-11"
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="size-4" aria-hidden="true" />
              )}
              <span>{saving ? "Saving…" : "Save profile"}</span>
            </button>
          </div>
        </form>

        {/* Right: Identity Verification Summary Card */}
        <aside
          aria-labelledby="profile-identity-title"
          className="border-divider bg-surface grid justify-items-start gap-2.5 rounded-xl border p-5 sm:p-7"
        >
          <span
            aria-hidden="true"
            className="bg-primary text-primary-foreground mb-1 inline-grid size-[42px] place-items-center rounded-[10px]"
          >
            <ShieldCheck className="size-5" />
          </span>
          <h2 id="profile-identity-title" className="text-[20px] font-bold">
            Identity verification
          </h2>
          {status && <VerificationBadge verification={status.verification} />}
          <p className="text-muted-foreground text-sm leading-relaxed">
            {verificationSummaryCopy[verificationKey]}
          </p>
          {status && !status.profileComplete && (
            <p className="text-muted-foreground text-[13px]">
              Save a complete profile to unlock listing creation once verified.
            </p>
          )}
          <button
            type="button"
            onClick={scrollToVerification}
            className="border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring mt-1 inline-flex min-h-[41px] cursor-pointer items-center justify-center gap-2 rounded-lg border px-3.5 text-[0.82rem] font-bold transition-colors focus-visible:outline-2 pointer-coarse:min-h-11"
          >
            {verificationKey === "not_verified"
              ? "Start verification"
              : "View verification"}
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </button>
        </aside>
      </div>

      {/* Embedded Verification Section */}
      <div id="verify-account" className="scroll-mt-6">
        {status?.verification === "verified" ? (
          <section className="border-divider bg-surface grid justify-items-start gap-2.5 rounded-xl border p-5 sm:p-7">
            <span
              aria-hidden="true"
              className="bg-primary text-primary-foreground inline-grid size-[42px] place-items-center rounded-[10px]"
            >
              <ShieldCheck className="size-5" />
            </span>
            <h2 className="text-[20px] font-bold">Account verified</h2>
            <VerificationBadge verification="verified" />
            <p className="text-muted-foreground text-[13px]">
              Your government ID and selfie have been reviewed and approved. You
              have full access to post, manage, and publish your rental
              listings.
            </p>

            {verificationDetails && (
              <dl className="flex flex-wrap gap-x-6 gap-y-3 py-3">
                <div>
                  <dt className="text-muted-foreground text-xs">
                    Document type
                  </dt>
                  <dd className="mt-0.5 text-sm font-bold">
                    {ID_TYPE_LABELS[verificationDetails.id_type as IdType] ??
                      verificationDetails.id_type}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs">Submitted</dt>
                  <dd className="mt-0.5 text-sm font-bold tabular-nums">
                    {formatVerificationDate(verificationDetails.submitted_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs">Reviewed</dt>
                  <dd className="mt-0.5 text-sm font-bold tabular-nums">
                    {formatVerificationDate(verificationDetails.reviewed_at)}
                  </dd>
                </div>
              </dl>
            )}
          </section>
        ) : status?.verification === "pending" ? (
          <section className="border-divider bg-surface grid justify-items-start gap-2.5 rounded-xl border p-5 sm:p-7">
            <span
              aria-hidden="true"
              className="bg-primary text-primary-foreground inline-grid size-[42px] place-items-center rounded-[10px]"
            >
              <Clock className="size-5" />
            </span>
            <h2 className="text-[20px] font-bold">Verification in review</h2>
            <VerificationBadge verification="pending" />
            <p className="text-muted-foreground text-[13px]">
              Your verification documents are currently being reviewed by an
              admin. We&apos;ll notify you once your verification has been
              reviewed.
            </p>

            {verificationDetails && (
              <dl className="flex flex-wrap gap-x-6 gap-y-3 py-3">
                <div>
                  <dt className="text-muted-foreground text-xs">
                    Document type
                  </dt>
                  <dd className="mt-0.5 text-sm font-bold">
                    {ID_TYPE_LABELS[verificationDetails.id_type as IdType] ??
                      verificationDetails.id_type}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs">Submitted</dt>
                  <dd className="mt-0.5 text-sm font-bold tabular-nums">
                    {formatVerificationDate(verificationDetails.submitted_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs">Reviewed</dt>
                  <dd className="mt-0.5 text-sm font-bold">Awaiting review</dd>
                </div>
              </dl>
            )}
          </section>
        ) : (
          userId && (
            <VerifyAccountForm
              compact
              landlordId={userId}
              profileName={fullName.trim() || null}
              rejectionReason={status?.rejectionReason ?? null}
            />
          )
        )}
      </div>
    </div>
  );
}
