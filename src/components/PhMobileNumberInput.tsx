"use client";

import { toPhMobileDigits } from "@/lib/ph-mobile-number";
import { cn } from "@/lib/utils";

type PhMobileNumberInputProps = {
  id: string;
  /** The 10 digits after +63 ("9171234567"), not the saved "09..." form. */
  value: string;
  onChange: (digits: string) => void;
  /** Whether the field is required by the form (defaults to true). */
  required?: boolean;
  /** Extra classes for the box around the field, e.g. its height. */
  className?: string;
  "aria-describedby"?: string;
  "aria-labelledby"?: string;
};

/**
 * The landlord or renter contact number: a fixed "+63", then the 10 digits after
 * it (#225, S2-01). Used by ProfileSetupModal, LandlordProfileForm, and RenterProfileForm,
 * which load a saved number with toPhMobileDigits() and save
 * toStoredPhMobileNumber(value) (src/lib/ph-mobile-number.ts).
 *
 * - inputMode="numeric" opens the number pad on phones (digits only).
 * - Every change goes through toPhMobileDigits(), so letters, symbols and
 *   spaces never stay in the field, a pasted or autofilled "0917..." or
 *   "+63 917..." becomes the 10 digits, and it stops at 10.
 * - No maxLength, on purpose: the browser cuts pasted text to fit BEFORE
 *   onChange sees it, so "+63 917 123 4567" would arrive as "+63 917 12".
 */
export default function PhMobileNumberInput({
  id,
  value,
  onChange,
  required = true,
  className,
  "aria-describedby": ariaDescribedBy,
  "aria-labelledby": ariaLabelledBy,
}: PhMobileNumberInputProps) {
  return (
    <div
      className={cn(
        "border-divider bg-background focus-within:outline-ring flex min-h-[42px] w-full items-center overflow-hidden rounded-lg border transition-colors focus-within:outline-2 focus-within:outline-offset-2",
        className,
      )}
    >
      {/* Not part of the value. Screen readers get "+63" from the hint
          under the field (aria-describedby). */}
      <span
        aria-hidden="true"
        className="border-divider bg-surface text-foreground flex min-h-[40px] items-center border-r px-3 text-sm font-semibold select-none"
      >
        +63
      </span>
      <input
        id={id}
        type="tel"
        inputMode="numeric"
        autoComplete="tel"
        required={required}
        placeholder="917 000 2468"
        aria-describedby={ariaDescribedBy}
        aria-labelledby={ariaLabelledBy}
        value={value}
        onChange={(e) => onChange(toPhMobileDigits(e.target.value))}
        className="text-foreground placeholder:text-muted-foreground min-h-[40px] min-w-0 flex-1 bg-transparent px-3 text-sm font-medium focus:outline-none pointer-coarse:text-base"
      />
    </div>
  );
}
