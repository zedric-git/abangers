"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import { X, Loader2, Eye, EyeOff, User, Building } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog";
import { createClient } from "@/lib/supabase/client";
import {
  loginSchema,
  mapAuthError,
  signUpSchema,
  type SignUpRole,
} from "@/lib/validations/auth";
import { resolvePostLoginPath } from "@/lib/auth/post-login";
import {
  appendNextParam,
  resolveSafeNextPath,
} from "@/lib/auth/safe-next-path";
import { signUpWithProfile } from "@/lib/auth/sign-up";
import { cn } from "@/lib/utils";

interface LandlordAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: "login" | "signup";
  initialRole?: SignUpRole;
  promptTitle?: string;
  promptDescription?: string;
  redirectTo?: string;
}

/**
 * The login / sign-up popup, opened from the home page.
 * Supports both renters and landlords (S2-01).
 *
 * Built on shadcn's Dialog (#245): Escape and a click outside close it,
 * Tab stays inside it, screen readers announce it as a dialog named by
 * its title, the page behind can't scroll, and focus goes back to the
 * button that opened it.
 */
export default function LandlordAuthModal({
  isOpen,
  onClose,
  initialMode = "signup",
  initialRole = "landlord",
  promptTitle,
  promptDescription,
  redirectTo,
}: LandlordAuthModalProps) {
  const fieldId = useId();
  const router = useRouter();
  const supabase = createClient();
  // The button that opened the popup, to give focus back to on close.
  const openerRef = useRef<HTMLElement | null>(null);

  const [isLoginMode, setIsLoginMode] = useState(initialMode === "login");
  const [role, setRole] = useState<SignUpRole>(initialRole);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  // Per-field messages from the shared Zod schemas, keyed by field name
  // (e.g. fieldErrors.confirmPassword = "Passwords don't match").
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  /**
   * Validates with the shared auth schemas (src/lib/validations/auth.ts),
   * so the client and any future entry point use the same rules.
   * Returns true if the form is valid.
   */
  const validate = () => {
    const result = isLoginMode
      ? loginSchema.safeParse({ email, password })
      : signUpSchema.safeParse({
          fullName,
          email,
          password,
          confirmPassword,
          role,
        });

    if (result.success) {
      setFieldErrors({});
      return true;
    }

    // Keep the first message for each field.
    const errors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const field = String(issue.path[0]);
      errors[field] ??= issue.message;
    }
    setFieldErrors(errors);
    return false;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!validate()) return;
    setLoading(true);

    try {
      if (isLoginMode) {
        // Sign In
        const { data, error: signInError } =
          await supabase.auth.signInWithPassword({
            email,
            password,
          });

        if (signInError) throw signInError;

        if (data.user) {
          // Shared role-based redirect (src/lib/auth/post-login.ts, #170).
          const result = await resolvePostLoginPath(supabase, data.user);
          if (!result.ok) {
            // Don't leave them signed in with no usable role.
            await supabase.auth.signOut();
            setError(result.message);
            return;
          }

          const safeRedirect = resolveSafeNextPath(redirectTo, "");
          if (safeRedirect && !result.path.includes("profile-setup")) {
            router.push(safeRedirect);
          } else if (safeRedirect && result.path === "/renter/profile-setup") {
            router.push(appendNextParam(result.path, safeRedirect));
          } else {
            router.push(result.path);
          }
          onClose();
        }
      } else {
        // Sign Up (Renter or Landlord) — shared flow, including the
        // already-registered-email check (src/lib/auth/sign-up.ts).
        const result = await signUpWithProfile(supabase, {
          email,
          password,
          fullName,
          role,
        });

        if (!result.ok) {
          setError(result.message);
          return;
        }

        if (result.kind === "signed-in") {
          // Direct new users through their role-specific profile setup,
          // keeping a renter's intended listing path intact (#402).
          const setupPath =
            role === "landlord"
              ? "/profile-setup"
              : appendNextParam("/renter/profile-setup", redirectTo);
          router.push(setupPath);
          onClose();
        } else {
          setSuccess(
            "Registration successful! Please check your email to confirm your account.",
          );
          setFullName("");
          setEmail("");
          setPassword("");
          setConfirmPassword("");
        }
      }
    } catch (err) {
      const errorMessage =
        err instanceof Error
          ? mapAuthError(err)
          : "An unexpected error occurred";
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        // Called when Escape, a click outside or the X closes it.
        if (!open) onClose();
      }}
    >
      {/*
        Put together from the dialog's parts instead of shadcn's
        DialogContent, which always draws its own lighter overlay with no
        blur. This keeps the popup looking as it did before.
      */}
      <DialogPortal>
        <DialogOverlay className="bg-[#21162d8a]" />

        {/* Modal Card */}
        <DialogPrimitive.Content
          data-slot="dialog-content"
          // The home page mounts this popup only while it's open, so there's
          // no DialogTrigger for Radix to give focus back to. Remember the
          // button that opened it (it still has focus at this point)...
          onOpenAutoFocus={() => {
            const opener = document.activeElement;
            openerRef.current = opener instanceof HTMLElement ? opener : null;
          }}
          // ...and focus it again when the popup closes.
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            openerRef.current?.focus();
          }}
          className="surface-elevated border-divider bg-surface text-foreground fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(520px,calc(100%-24px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-y-auto overscroll-contain rounded-[13px] border p-0 text-left outline-none"
        >
          <header className="bg-surface sticky top-0 z-10 flex items-center justify-between gap-2 px-[19px] pt-3.5 pb-[9px] max-[432px]:px-4">
            <DialogTitle className="text-[1.35rem] leading-[1.13] font-[750] tracking-[-0.024em]">
              {isLoginMode ? "Log in" : promptTitle || "Create an account"}
            </DialogTitle>
            <DialogClose
              className="border-divider bg-surface text-accent-foreground hover:border-accent-foreground hover:bg-subtle focus-visible:outline-ring inline-grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg border transition-[background-color,border-color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-[3px] active:translate-y-px"
              aria-label="Close dialog"
            >
              <X className="size-4" />
            </DialogClose>
          </header>

          <div className="grid gap-[11px] px-[19px] pb-[19px] max-[432px]:px-4">
            {promptDescription && !isLoginMode ? (
              <DialogDescription className="text-muted-foreground text-sm leading-relaxed">
                {promptDescription}
              </DialogDescription>
            ) : (
              <DialogDescription className="sr-only">
                {isLoginMode
                  ? "Log in to Abangers"
                  : "Create an Abangers account"}
              </DialogDescription>
            )}

            {/* Error / Success Alerts */}
            {error && (
              <div
                role="alert"
                className="border-divider bg-error-bg text-error-text rounded-lg border px-3 py-2.5 text-sm leading-snug"
              >
                {error}
              </div>
            )}
            {success && (
              <div
                role="status"
                className="border-divider bg-good-bg text-good rounded-lg border px-3 py-2.5 text-sm leading-snug"
              >
                {success}
              </div>
            )}

            {/* Form */}
            {/* noValidate: the shared Zod schemas show the messages, not the browser */}
            <form
              onSubmit={handleSubmit}
              noValidate
              className="grid gap-[11px]"
            >
              {!isLoginMode && (
                <>
                  <fieldset className="m-0 grid gap-1.5 border-0 p-0">
                    <legend className="text-foreground text-[0.82rem] font-[680]">
                      I am a
                    </legend>
                    <div className="border-divider bg-background grid grid-cols-2 gap-1.5 rounded-lg border p-1">
                      <button
                        type="button"
                        aria-pressed={role === "renter"}
                        onClick={() => setRole("renter")}
                        className={cn(
                          "focus-visible:outline-ring flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md text-sm transition-colors focus-visible:outline-2",
                          role === "renter"
                            ? "bg-accent text-accent-foreground font-[750]"
                            : "text-muted-foreground hover:bg-subtle hover:text-foreground font-[650]",
                        )}
                      >
                        <User className="size-4" />
                        <span>Renter</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={role === "landlord"}
                        onClick={() => setRole("landlord")}
                        className={cn(
                          "focus-visible:outline-ring flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md text-sm transition-colors focus-visible:outline-2",
                          role === "landlord"
                            ? "bg-accent text-accent-foreground font-[750]"
                            : "text-muted-foreground hover:bg-subtle hover:text-foreground font-[650]",
                        )}
                      >
                        <Building className="size-4" />
                        <span>Landlord</span>
                      </button>
                    </div>
                  </fieldset>

                  <div className="grid min-w-0 gap-[5px]">
                    <label
                      htmlFor={fieldId + "-fullName"}
                      className="text-foreground text-[0.82rem] font-[680]"
                    >
                      Full name
                    </label>
                    <input
                      id={fieldId + "-fullName"}
                      aria-describedby={
                        fieldErrors.fullName
                          ? fieldId + "-fullName-error"
                          : undefined
                      }
                      type="text"
                      placeholder="Full name"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      aria-invalid={!!fieldErrors.fullName}
                      className="border-divider bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-accent-foreground aria-[invalid=true]:border-accent-foreground min-h-11 w-full rounded-lg border px-2.5 py-[7px] text-base font-[520] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                    />
                    <FieldError
                      id={fieldId + "-fullName-error"}
                      message={fieldErrors.fullName}
                    />
                  </div>
                </>
              )}

              <div className="grid min-w-0 gap-[5px]">
                <label
                  htmlFor={fieldId + "-email"}
                  className="text-foreground text-[0.82rem] font-[680]"
                >
                  Email address
                </label>
                <input
                  id={fieldId + "-email"}
                  aria-describedby={
                    fieldErrors.email ? fieldId + "-email-error" : undefined
                  }
                  type="email"
                  placeholder="Email address"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-invalid={!!fieldErrors.email}
                  className="border-divider bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-accent-foreground aria-[invalid=true]:border-accent-foreground min-h-11 w-full rounded-lg border px-2.5 py-[7px] text-base font-[520] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                />
                <FieldError
                  id={fieldId + "-email-error"}
                  message={fieldErrors.email}
                />
              </div>

              <div className="grid min-w-0 gap-[5px]">
                <label
                  htmlFor={fieldId + "-password"}
                  className="text-foreground text-[0.82rem] font-[680]"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id={fieldId + "-password"}
                    aria-describedby={
                      fieldErrors.password
                        ? fieldId + "-password-error"
                        : undefined
                    }
                    type={showPassword ? "text" : "password"}
                    placeholder="Password"
                    autoComplete={
                      isLoginMode ? "current-password" : "new-password"
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    aria-invalid={!!fieldErrors.password}
                    className="border-divider bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-accent-foreground aria-[invalid=true]:border-accent-foreground min-h-11 w-full rounded-lg border py-[7px] pr-11 pl-2.5 text-base font-[520] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-md p-1.5"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
                <FieldError
                  id={fieldId + "-password-error"}
                  message={fieldErrors.password}
                />
              </div>

              {!isLoginMode && (
                <div className="grid min-w-0 gap-[5px]">
                  {/* Has its own show/hide toggle, separate from the password field */}
                  <label
                    htmlFor={fieldId + "-confirmPassword"}
                    className="text-foreground text-[0.82rem] font-[680]"
                  >
                    Confirm password
                  </label>
                  <div className="relative">
                    <input
                      id={fieldId + "-confirmPassword"}
                      aria-describedby={
                        fieldErrors.confirmPassword
                          ? fieldId + "-confirmPassword-error"
                          : undefined
                      }
                      type={showConfirmPassword ? "text" : "password"}
                      placeholder="Confirm password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      aria-invalid={!!fieldErrors.confirmPassword}
                      className="border-divider bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-accent-foreground aria-[invalid=true]:border-accent-foreground min-h-11 w-full rounded-lg border py-[7px] pr-11 pl-2.5 text-base font-[520] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-md p-1.5"
                      aria-label={
                        showConfirmPassword
                          ? "Hide confirm password"
                          : "Show confirm password"
                      }
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="size-4" />
                      ) : (
                        <Eye className="size-4" />
                      )}
                    </button>
                  </div>
                  <FieldError
                    id={fieldId + "-confirmPassword-error"}
                    message={fieldErrors.confirmPassword}
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-lime-depth border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg border text-[0.82rem] font-[750] focus-visible:outline-2 focus-visible:outline-offset-[3px] disabled:opacity-55"
              >
                {loading ? (
                  <Loader2 className="size-5 animate-spin" />
                ) : isLoginMode ? (
                  "Log in"
                ) : (
                  "Create account"
                )}
              </button>
            </form>

            {/* Footer toggle */}
            <div className="text-muted-foreground flex flex-wrap items-center justify-center gap-x-1.5 text-sm">
              {isLoginMode ? (
                <>
                  <span>New to Abangers?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsLoginMode(false);
                      setError(null);
                      setSuccess(null);
                      setFieldErrors({});
                    }}
                    className="text-accent-foreground focus-visible:outline-accent-foreground inline-flex min-h-11 cursor-pointer items-center rounded-lg px-0.5 font-[650] underline underline-offset-[0.2em] focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    Create an account
                  </button>
                </>
              ) : (
                <>
                  <span>Already have an account?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsLoginMode(true);
                      setError(null);
                      setSuccess(null);
                      setFieldErrors({});
                    }}
                    className="text-accent-foreground focus-visible:outline-accent-foreground inline-flex min-h-11 cursor-pointer items-center rounded-lg px-0.5 font-[650] underline underline-offset-[0.2em] focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    Log in
                  </button>
                </>
              )}
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}

/** Error message under a field, or nothing when the field is valid. */
function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-error-text px-0.5 text-xs">
      {message}
    </p>
  );
}
