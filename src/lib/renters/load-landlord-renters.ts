import type { SupabaseClient } from "@supabase/supabase-js";
import { summarizeBills, type BillRecord, type BillSummary } from "@/lib/bills";
import {
  billCategorySchema,
  billStatusSchema,
  paymentMethodSchema,
} from "@/lib/validations/bill";
import {
  BOOKING_STATUSES,
  bookingStatusSchema,
  type BookingStatus,
} from "@/lib/validations/booking";
import type { Database } from "@/types/database";

type BookingRow = Database["public"]["Tables"]["bookings"]["Row"];
type BookingBillRow = Database["public"]["Tables"]["booking_bills"]["Row"];
type VisitRequestRow = Database["public"]["Tables"]["visit_requests"]["Row"];

export interface RenterProfileSummary {
  id: string;
  fullName: string;
  email: string | null;
  contactNumber: string | null;
}

export interface RenterListingSummary {
  id: string;
  title: string;
  monthlyRent: number;
}

export interface LandlordTenantRecord {
  id: BookingRow["id"];
  listingId: BookingRow["listing_id"];
  renterId: BookingRow["renter_id"];
  status: BookingStatus;
  bookedAt: BookingRow["created_at"];
  renter: RenterProfileSummary;
  listing: RenterListingSummary;
  bills: BillRecord[];
}

export interface InterestedRenterRecord {
  id: VisitRequestRow["id"];
  listingId: VisitRequestRow["listing_id"];
  renterId: VisitRequestRow["renter_id"];
  status: "pending" | "confirmed";
  visitDate: VisitRequestRow["visit_date"];
  startTime: VisitRequestRow["start_time"];
  endTime: VisitRequestRow["end_time"];
  attendees: VisitRequestRow["attendees"];
  message: VisitRequestRow["message"];
  createdAt: VisitRequestRow["created_at"];
  renter: RenterProfileSummary;
  listing: RenterListingSummary;
}

export interface LoadLandlordRentersResult {
  ok: boolean;
  reservedRenters: LandlordTenantRecord[];
  tenants: LandlordTenantRecord[];
  endedWithUnpaidBills: LandlordTenantRecord[];
  interestedRenters: InterestedRenterRecord[];
  billSummary: BillSummary;
  error?: { code?: string; message?: string } | null;
}

const EMPTY_BILL_SUMMARY: BillSummary = {
  outstanding: 0,
  overdue: 0,
  paidThisMonth: 0,
  overdueCount: 0,
  unpaidCount: 0,
};

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

function normalizeProfile(
  profile:
    | Pick<ProfileRow, "id" | "full_name" | "email" | "contact_number">
    | null
    | undefined,
  fallbackId: string,
): RenterProfileSummary {
  const fullName = profile?.full_name?.trim() || "Renter";
  return {
    id: profile?.id ?? fallbackId,
    fullName,
    email: profile?.email ?? null,
    contactNumber: profile?.contact_number ?? null,
  };
}

function normalizeBillRow(
  row: Pick<
    BookingBillRow,
    | "id"
    | "booking_id"
    | "category"
    | "label"
    | "amount"
    | "due_date"
    | "note"
    | "status"
    | "paid_at"
    | "payment_method"
    | "payment_reference"
    | "created_at"
    | "updated_at"
  >,
): BillRecord {
  const parsedCategory = billCategorySchema.safeParse(row.category);
  const parsedStatus = billStatusSchema.safeParse(row.status);
  const parsedMethod = row.payment_method
    ? paymentMethodSchema.safeParse(row.payment_method)
    : null;

  return {
    id: row.id,
    bookingId: row.booking_id,
    category: parsedCategory.success ? parsedCategory.data : "other",
    label: row.label,
    amount: Number(row.amount),
    dueDate: row.due_date,
    note: row.note ?? null,
    status: parsedStatus.success ? parsedStatus.data : "unpaid",
    paidAt: row.paid_at ?? null,
    paymentMethod: parsedMethod?.success ? parsedMethod.data : null,
    paymentReference: row.payment_reference ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Loads reserved bookings (`reservedRenters`), active bookings (`tenants`),
 * ended/cancelled bookings with unpaid bills (`endedWithUnpaidBills`),
 * pending/confirmed visit requests (`interestedRenters`), and bill totals
 * across all bookings owned by `landlordId` (#284, #363, #384).
 *
 * Uses `listings!inner(...)` so PostgREST drops rows whose listing doesn't
 * match `landlord_id`, and is shared directly with `#285`'s RLS DB tests.
 */
export async function loadLandlordRenters(
  supabase: SupabaseClient<Database>,
  landlordId: string,
): Promise<LoadLandlordRentersResult> {
  const [bookingsRes, visitsRes, billsRes] = await Promise.all([
    supabase
      .from("bookings")
      .select(
        `
          id,
          listing_id,
          renter_id,
          status,
          created_at,
          profiles!bookings_renter_id_fkey (
            id,
            full_name,
            email,
            contact_number
          ),
          listings!inner (
            id,
            title,
            monthly_rent,
            landlord_id
          )
        `,
      )
      .in("status", [...BOOKING_STATUSES])
      .eq("listings.landlord_id", landlordId)
      .order("created_at", { ascending: false }),
    supabase
      .from("visit_requests")
      .select(
        `
          id,
          listing_id,
          renter_id,
          status,
          visit_date,
          start_time,
          end_time,
          attendees,
          message,
          created_at,
          profiles!visit_requests_renter_id_fkey (
            id,
            full_name,
            email,
            contact_number
          ),
          listings!inner (
            id,
            title,
            monthly_rent,
            landlord_id
          )
        `,
      )
      .in("status", ["pending", "confirmed"])
      .eq("listings.landlord_id", landlordId)
      .order("visit_date", { ascending: true })
      .order("start_time", { ascending: true }),
    supabase
      .from("booking_bills")
      .select(
        `
          id,
          booking_id,
          category,
          label,
          amount,
          due_date,
          note,
          status,
          paid_at,
          payment_method,
          payment_reference,
          created_at,
          updated_at
        `,
      )
      .eq("landlord_id", landlordId)
      .order("due_date", { ascending: false }),
  ]);

  if (bookingsRes.error || visitsRes.error || billsRes.error) {
    const firstError =
      bookingsRes.error ?? visitsRes.error ?? billsRes.error ?? null;
    console.error("Failed to load landlord renters:", firstError);
    return {
      ok: false,
      reservedRenters: [],
      tenants: [],
      endedWithUnpaidBills: [],
      interestedRenters: [],
      billSummary: EMPTY_BILL_SUMMARY,
      error: firstError,
    };
  }

  const allBills: BillRecord[] = (billsRes.data ?? []).map(normalizeBillRow);
  const billsByBookingId = new Map<string, BillRecord[]>();
  for (const bill of allBills) {
    const existing = billsByBookingId.get(bill.bookingId);
    if (existing) {
      existing.push(bill);
    } else {
      billsByBookingId.set(bill.bookingId, [bill]);
    }
  }

  const allBookings: LandlordTenantRecord[] = (bookingsRes.data ?? []).map(
    (row) => {
      const parsedStatus = bookingStatusSchema.safeParse(row.status);
      const status: BookingStatus = parsedStatus.success
        ? parsedStatus.data
        : "reserved";

      return {
        id: row.id,
        listingId: row.listing_id,
        renterId: row.renter_id,
        status,
        bookedAt: row.created_at,
        renter: normalizeProfile(row.profiles, row.renter_id),
        listing: {
          id: row.listings.id,
          title: row.listings.title,
          monthlyRent: row.listings.monthly_rent,
        },
        bills: billsByBookingId.get(row.id) ?? [],
      };
    },
  );

  const reservedRenters = allBookings.filter((b) => b.status === "reserved");
  const tenants = allBookings.filter((b) => b.status === "active");
  const endedWithUnpaidBills = allBookings.filter(
    (b) =>
      (b.status === "completed" || b.status === "cancelled") &&
      b.bills.some((bill) => bill.status === "unpaid"),
  );

  const interestedRenters: InterestedRenterRecord[] = (
    visitsRes.data ?? []
  ).map((row) => ({
    id: row.id,
    listingId: row.listing_id,
    renterId: row.renter_id,
    status: row.status === "confirmed" ? "confirmed" : "pending",
    visitDate: row.visit_date,
    startTime: row.start_time,
    endTime: row.end_time,
    attendees: row.attendees,
    message: row.message,
    createdAt: row.created_at,
    renter: normalizeProfile(row.profiles, row.renter_id),
    listing: {
      id: row.listings.id,
      title: row.listings.title,
      monthlyRent: row.listings.monthly_rent,
    },
  }));

  return {
    ok: true,
    reservedRenters,
    tenants,
    endedWithUnpaidBills,
    interestedRenters,
    billSummary: summarizeBills(allBills),
  };
}
