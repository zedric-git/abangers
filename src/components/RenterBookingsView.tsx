import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  BookmarkCheck,
  Building,
  Calendar,
  ExternalLink,
  MapPin,
  MessageSquare,
  Search,
} from "lucide-react";
import type { RenterBookingItem } from "@/lib/renter-bookings";

interface RenterBookingsViewProps {
  initialBookings: RenterBookingItem[];
  loadError?: boolean;
}

function formatBookedDate(createdAt: string): string {
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) return createdAt;
  return parsed.toLocaleDateString("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function statusBadgeClasses(status: string): string {
  if (status === "active") {
    return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300";
  }
  if (status === "cancelled") {
    return "bg-zinc-100 text-zinc-600 ring-1 ring-zinc-500/20 dark:bg-zinc-800 dark:text-zinc-400";
  }
  if (status === "completed") {
    return "bg-blue-50 text-blue-700 ring-1 ring-blue-600/20 dark:bg-blue-950/60 dark:text-blue-300";
  }
  return "bg-purple-50 text-purple-700 ring-1 ring-purple-600/20 dark:bg-purple-950/60 dark:text-purple-300";
}

function statusDotClasses(status: string): string {
  if (status === "active") return "bg-emerald-500";
  if (status === "cancelled") return "bg-zinc-400";
  if (status === "completed") return "bg-blue-500";
  return "bg-purple-600";
}

export default function RenterBookingsView({
  initialBookings,
  loadError = false,
}: RenterBookingsViewProps) {
  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-1.5 text-xs font-medium">
          <span className="text-zinc-400 dark:text-zinc-500">Renter</span>
          <span className="text-zinc-400 dark:text-zinc-500">/</span>
          <span className="font-semibold text-purple-600 dark:text-purple-400">
            My Bookings
          </span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            My Bookings
          </h1>
          {!loadError && (
            <span className="inline-flex items-center rounded-full bg-purple-500/10 px-2.5 py-0.5 text-xs font-bold text-purple-600 dark:text-purple-400">
              {initialBookings.length}{" "}
              {initialBookings.length === 1 ? "Booking" : "Bookings"}
            </span>
          )}
        </div>
      </div>

      {/* Bookings List */}
      <div className="space-y-4">
        {loadError ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="space-y-1">
              <p className="font-semibold">Couldn&apos;t load your bookings</p>
              <p className="text-xs text-rose-600 dark:text-rose-400">
                Please refresh the page to try again.
              </p>
            </div>
          </div>
        ) : initialBookings.length > 0 ? (
          initialBookings.map((booking) => {
            const listing = booking.listing;
            const fullLocation = listing
              ? [listing.address, listing.city].filter(Boolean).join(", ")
              : "";

            return (
              <article
                key={booking.id}
                className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-2xs transition-all hover:border-purple-300 hover:shadow-md sm:p-6 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-purple-700/60"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center">
                    {/* Listing Cover Photo */}
                    <div className="relative h-36 w-full shrink-0 overflow-hidden rounded-2xl bg-zinc-100 sm:h-28 sm:w-40 dark:bg-zinc-800">
                      {listing?.coverPhoto ? (
                        <Image
                          src={listing.coverPhoto}
                          alt={listing.title}
                          fill
                          sizes="(max-width: 640px) 100vw, 160px"
                          className="object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-zinc-400 dark:text-zinc-600">
                          <Building className="h-8 w-8 stroke-[1.5]" />
                        </div>
                      )}
                    </div>

                    {/* Booking Details */}
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {listing ? (
                          <Link
                            href={`/dashboard/renter/listings/${listing.id}`}
                            className="text-base font-bold text-zinc-900 transition-colors hover:text-purple-600 dark:text-zinc-50 dark:hover:text-purple-400"
                          >
                            {listing.title}
                          </Link>
                        ) : (
                          <span className="text-base font-bold text-zinc-500 dark:text-zinc-400">
                            No longer listed
                          </span>
                        )}

                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusBadgeClasses(
                            booking.status,
                          )}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${statusDotClasses(
                              booking.status,
                            )}`}
                          />
                          {booking.statusLabel}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                        {listing && (
                          <span className="font-bold text-purple-600 dark:text-purple-400">
                            ₱{listing.monthlyRent.toLocaleString("en-PH")} / mo
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1.5 font-medium text-zinc-600 dark:text-zinc-300">
                          <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                          Booked on {formatBookedDate(booking.bookedAt)}
                        </span>
                      </div>

                      {fullLocation && (
                        <p className="flex items-start gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                          <span>{fullLocation}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Actions (hidden when listing is archived/draft) */}
                  {listing && (
                    <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                      <Link
                        href={`/dashboard/renter/listings/${listing.id}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-purple-600 px-3.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-purple-700"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>View Listing</span>
                      </Link>
                      <Link
                        href={`/dashboard/renter/messages?listing=${listing.id}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                      >
                        <MessageSquare className="h-3.5 w-3.5 text-purple-500" />
                        <span>Chat Landlord</span>
                      </Link>
                    </div>
                  )}
                </div>
              </article>
            );
          })
        ) : (
          <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-zinc-200 bg-zinc-50/50 py-16 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-100 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400">
              <BookmarkCheck className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-sm font-bold text-zinc-900 dark:text-zinc-100">
              No bookings yet
            </h2>
            <p className="mt-1 max-w-xs text-xs text-zinc-500 dark:text-zinc-400">
              When you confirm a room reservation from a listing, it will appear
              here.
            </p>
            <Link
              href="/dashboard/renter"
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-purple-600 px-5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-purple-700"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Find a Place</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
