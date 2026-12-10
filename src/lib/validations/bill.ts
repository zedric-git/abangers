import { z } from "zod";

/** Every bill category accepted by 0029's booking_bills_category_check. */
export const BILL_CATEGORIES = [
  "rent",
  "electricity",
  "water",
  "internet",
  "deposit",
  "advance",
  "other",
] as const;

export const billCategorySchema = z.enum(BILL_CATEGORIES);
export type BillCategory = z.infer<typeof billCategorySchema>;

/** Every stored status accepted by 0029's booking_bills_status_check. */
export const BILL_STATUSES = ["unpaid", "paid", "void"] as const;

export const billStatusSchema = z.enum(BILL_STATUSES);
export type BillStatus = z.infer<typeof billStatusSchema>;

/** Every payment method accepted by 0029's booking_bills_payment_method_check. */
export const PAYMENT_METHODS = [
  "cash",
  "gcash",
  "bank_transfer",
  "other",
] as const;

export const paymentMethodSchema = z.enum(PAYMENT_METHODS);
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidCalendarDate(value: string): boolean {
  if (!DATE_ONLY_PATTERN.test(value)) return false;
  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function optionalTrimmedText(maxLength: number, fieldLabel: string) {
  return z
    .string()
    .trim()
    .max(maxLength, `${fieldLabel} must be ${maxLength} characters or fewer.`)
    .nullable()
    .optional()
    .transform((value) => {
      if (value === undefined || value === null || value === "") return null;
      return value;
    });
}

function hasAtMostTwoDecimals(value: number): boolean {
  const rounded = Math.round(value * 100);
  return Math.abs(value * 100 - rounded) < 1e-6;
}

/**
 * Shared validation schema for adding or editing a bill (#384, rule 2).
 * Matches 0029's constraints on booking_bills.
 */
export const billSchema = z.object({
  category: billCategorySchema,
  label: z
    .string({ message: "Enter a bill label." })
    .trim()
    .min(1, "Label is required.")
    .max(80, "Label must be 80 characters or fewer."),
  amount: z.coerce
    .number({ message: "Enter a valid amount." })
    .finite("Enter a valid amount.")
    .gt(0, "Amount must be greater than ₱0.")
    .max(1_000_000, "Amount cannot exceed ₱1,000,000.")
    .refine(hasAtMostTwoDecimals, "Enter at most 2 decimal places."),
  dueDate: z
    .string({ message: "Select a due date." })
    .regex(DATE_ONLY_PATTERN, "Choose a valid due date.")
    .refine(isValidCalendarDate, "Choose a valid due date."),
  note: optionalTrimmedText(300, "Note"),
});

export type BillInput = z.infer<typeof billSchema>;

export const addBillActionSchema = billSchema.extend({
  bookingId: z.string().uuid("Invalid booking ID."),
});

export type AddBillActionInput = z.infer<typeof addBillActionSchema>;

export const editBillActionSchema = billSchema.extend({
  billId: z.string().uuid("Invalid bill ID."),
});

export type EditBillActionInput = z.infer<typeof editBillActionSchema>;

/**
 * Shared validation schema for marking an unpaid bill as paid (#384, rule 2).
 */
export const markBillPaidSchema = z.object({
  billId: z.string().uuid("Invalid bill ID."),
  paymentMethod: paymentMethodSchema,
  paymentReference: optionalTrimmedText(60, "Payment reference"),
});

export type MarkBillPaidInput = z.infer<typeof markBillPaidSchema>;

export const billActionSchema = z.object({
  billId: z.string().uuid("Invalid bill ID."),
});

export type BillActionInput = z.infer<typeof billActionSchema>;
