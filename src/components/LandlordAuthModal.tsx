"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import { X, Home, Loader2, Eye, EyeOff, User, Building } from "lucide-react";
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

          if (
            redirectTo &&
            redirectTo.startsWith("/") &&
            !redirectTo.startsWith("//") &&
            !result.path.includes("profile-setup")
          ) {
            router.push(redirectTo);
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
          // Direct new users through their role-specific profile setup
          router.push(
            role === "landlord" ? "/profile-setup" : "/renter/profile-setup",
          );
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
        <DialogOverlay className="bg-black/60 backdrop-blur-sm" />

        {/* Modal Card */}
        <DialogPrimitive.Content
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
          className="border-divider bg-surface fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[440px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-y-auto rounded-xl border p-5 text-left shadow-2xl outline-none sm:p-6"
        >
          {/* Logo / Branding */}
          <div className="mb-4 flex items-center gap-2">
            <div className="bg-primary text-primary-foreground flex h-9 w-9 items-center justify-center rounded-lg">
              <Home className="h-5 w-5" />
            </div>
            <span className="text-xl font-bold tracking-tight text-purple-950 dark:text-zinc-50">
              Abangers
            </span>
          </div>

          {/* Title & Subtitle — DialogTitle names the dialog for screen readers */}
          <div className="mb-4 space-y-1">
            <DialogTitle className="text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl dark:text-zinc-50">
              {isLoginMode
                ? "Welcome back"
                : promptTitle || "Create an account"}
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-500 sm:text-sm dark:text-zinc-400">
              {isLoginMode
                ? "Sign in to access your account"
                : promptDescription || "Join Abangers as a renter or landlord"}
            </DialogDescription>
          </div>

          {/* Error / Success Alerts */}
          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-red-100 bg-red-50 p-3.5 text-sm text-red-600 dark:border-red-900/30 dark:bg-red-950/30 dark:text-red-400"
            >
              {error}
            </div>
          )}
          {success && (
            <div
              role="status"
              className="mb-4 rounded-xl border border-green-100 bg-green-50 p-3.5 text-sm text-green-700 dark:border-green-900/30 dark:bg-green-950/30 dark:text-green-400"
            >
              {success}
            </div>
          )}

          {/* Form */}
          {/* noValidate: the shared Zod schemas show the messages, not the browser */}
          <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
            {!isLoginMode && (
              <>
                <fieldset className="m-0 mb-5 space-y-2 border-0 p-0">
                  <legend className="text-xs font-semibold tracking-wide text-zinc-600 uppercase dark:text-zinc-400">
                    I am a
                  </legend>
                  <div className="grid grid-cols-2 gap-2 rounded-2xl border border-zinc-200/90 bg-zinc-100/90 p-1.5 shadow-2xs dark:border-zinc-800 dark:bg-zinc-800/80">
                    <button
                      type="button"
                      aria-pressed={role === "renter"}
                      onClick={() => setRole("renter")}
                      className={cn(
                        "flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-all sm:h-11.5",
                        role === "renter"
                          ? "bg-accent text-accent-foreground font-bold"
                          : "text-zinc-600 hover:bg-white/80 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-700/60 dark:hover:text-zinc-100",
                      )}
                    >
                      <User className="h-4 w-4" />
                      <span>Renter</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={role === "landlord"}
                      onClick={() => setRole("landlord")}
                      className={cn(
                        "flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-all sm:h-11.5",
                        role === "landlord"
                          ? "bg-accent text-accent-foreground font-bold"
                          : "text-zinc-600 hover:bg-white/80 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-700/60 dark:hover:text-zinc-100",
                      )}
                    >
                      <Building className="h-4 w-4" />
                      <span>Landlord</span>
                    </button>
                  </div>
                </fieldset>

                <div className="!mt-5 space-y-1">
                  <label
                    htmlFor={fieldId + "-fullName"}
                    className="block text-sm font-semibold"
                  >
                    Full Name
                  </label>
                  <input
                    id={fieldId + "-fullName"}
                    aria-describedby={
                      fieldErrors.fullName
                        ? fieldId + "-fullName-error"
                        : undefined
                    }
                    type="text"
                    placeholder="Full Name"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    aria-invalid={!!fieldErrors.fullName}
                    className="border-divider bg-background h-10 w-full rounded-lg border px-3.5 text-sm text-zinc-900 placeholder-zinc-400 transition-colors focus:border-purple-600 focus:bg-white focus:ring-1 focus:ring-purple-600 focus:outline-none sm:h-11 dark:text-white dark:placeholder-zinc-300 dark:focus:border-purple-500 dark:focus:bg-zinc-900 dark:focus:ring-purple-500"
                  />
                  <FieldError
                    id={fieldId + "-fullName-error"}
                    message={fieldErrors.fullName}
                  />
                </div>
              </>
            )}

            <div className="space-y-1">
              <label
                htmlFor={fieldId + "-email"}
                className="block text-sm font-semibold"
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
                className="border-divider bg-background h-10 w-full rounded-lg border px-3.5 text-sm text-zinc-900 placeholder-zinc-400 transition-colors focus:border-purple-600 focus:bg-white focus:ring-1 focus:ring-purple-600 focus:outline-none sm:h-11 dark:text-white dark:placeholder-zinc-300 dark:focus:border-purple-500 dark:focus:bg-zinc-900 dark:focus:ring-purple-500"
              />
              <FieldError
                id={fieldId + "-email-error"}
                message={fieldErrors.email}
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor={fieldId + "-password"}
                className="block text-sm font-semibold"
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
                  className="border-divider bg-background h-10 w-full rounded-lg border pr-10 pl-3.5 text-sm text-zinc-900 placeholder-zinc-400 transition-colors focus:border-purple-600 focus:bg-white focus:ring-1 focus:ring-purple-600 focus:outline-none sm:h-11 dark:text-white dark:placeholder-zinc-300 dark:focus:border-purple-500 dark:focus:bg-zinc-900 dark:focus:ring-purple-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute top-1/2 right-3 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </button>
              </div>
              <FieldError
                id={fieldId + "-password-error"}
                message={fieldErrors.password}
              />
            </div>

            {!isLoginMode && (
              <div className="space-y-1">
                {/* Has its own show/hide toggle, separate from the password field */}
                <label
                  htmlFor={fieldId + "-confirmPassword"}
                  className="block text-sm font-semibold"
                >
                  Confirm Password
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
                    placeholder="Confirm Password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    aria-invalid={!!fieldErrors.confirmPassword}
                    className="border-divider bg-background h-10 w-full rounded-lg border pr-10 pl-3.5 text-sm text-zinc-900 placeholder-zinc-400 transition-colors focus:border-purple-600 focus:bg-white focus:ring-1 focus:ring-purple-600 focus:outline-none sm:h-11 dark:text-white dark:placeholder-zinc-300 dark:focus:border-purple-500 dark:focus:bg-zinc-900 dark:focus:ring-purple-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
                    aria-label={
                      showConfirmPassword
                        ? "Hide confirm password"
                        : "Show confirm password"
                    }
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-5 w-5" />
                    ) : (
                      <Eye className="h-5 w-5" />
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
              className="bg-primary text-primary-foreground hover:bg-primary-hover flex h-10 w-full items-center justify-center rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 sm:h-11"
            >
              {loading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : isLoginMode ? (
                "Log In"
              ) : (
                "Create Account"
              )}
            </button>
          </form>

          {/* Footer toggle */}
          <div className="mt-4 text-center text-xs text-zinc-500 sm:text-sm dark:text-zinc-400">
            {isLoginMode ? (
              <>
                {"Don't have an account? "}
                <button
                  type="button"
                  onClick={() => {
                    setIsLoginMode(false);
                    setError(null);
                    setSuccess(null);
                    setFieldErrors({});
                  }}
                  className="font-semibold text-purple-700 hover:underline dark:text-purple-400"
                >
                  Sign up
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setIsLoginMode(true);
                    setError(null);
                    setSuccess(null);
                    setFieldErrors({});
                  }}
                  className="font-semibold text-purple-700 hover:underline dark:text-purple-400"
                >
                  Log in
                </button>
              </>
            )}
          </div>

          {/*
            Close Button — last in the card so the popup opens with focus
            on the first field; it still shows in the top-right corner.
          */}
          <DialogClose
            className="absolute top-4 right-4 rounded-full p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-600 sm:top-5 sm:right-5 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </DialogClose>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}

/** Red message under a field, or nothing when the field is valid. */
function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="px-1 text-xs text-red-600 dark:text-red-400">
      {message}
    </p>
  );
}
