"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Popover } from "radix-ui";
import {
  Archive,
  Building2,
  Ellipsis,
  Eye,
  Loader2,
  Pencil,
  RotateCcw,
  Send,
  Trash2,
} from "lucide-react";
import type { Listing } from "@/types/listing";
import DeleteListingModal from "@/components/DeleteListingModal";
import ListingStatusToggle from "@/components/ListingStatusToggle";
import ShareListingButton from "@/components/ShareListingButton";
import {
  archiveListingAction,
  restoreListingAction,
  publishListingAction,
} from "@/app/dashboard/landlord/listings/actions";

const visibilityActions = {
  archive: { label: "Archive", icon: Archive, action: archiveListingAction },
  restore: { label: "Restore", icon: RotateCcw, action: restoreListingAction },
  publish: { label: "Publish", icon: Send, action: publishListingAction },
};

export default function LandlordListingRow({
  listing,
  viewsCount,
  inquiriesCount,
}: {
  listing: Listing;
  viewsCount: number | null;
  inquiriesCount: number | null;
}) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const isDraft = listing.visibility === "draft";
  const isArchived = listing.visibility === "archived";
  const photo = listing.cover_image || listing.images?.[0];
  const detailHref = "/dashboard/landlord/listings/" + listing.id;
  const editHref = detailHref + "/edit";
  const {
    action,
    label,
    icon: VisibilityIcon,
  } = visibilityActions[
    isDraft ? "publish" : isArchived ? "restore" : "archive"
  ];

  function changeVisibility() {
    setActionError(null);
    startTransition(async () => {
      try {
        const result = await action(listing.id);
        if (result.success) {
          setMenuOpen(false);
          router.refresh();
        } else if (isDraft && result.needsEdit) {
          router.push(editHref + "?notice=complete-to-publish");
        } else {
          setActionError(result.error);
        }
      } catch (error) {
        setActionError(
          error instanceof Error
            ? error.message
            : "Could not update the listing.",
        );
      }
    });
  }

  return (
    <tr role="row">
      <td role="cell" className="property-cell">
        <Link
          href={isDraft ? editHref : detailHref}
          className="focus-visible:outline-ring flex min-w-0 items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 hover:[&_strong]:underline"
        >
          <span className="bg-subtle text-accent-foreground relative grid h-[47px] w-[62px] shrink-0 place-items-center overflow-hidden rounded-md">
            {photo ? (
              <Image
                src={photo}
                alt=""
                fill
                sizes="62px"
                className="object-cover"
              />
            ) : (
              <Building2 aria-hidden="true" className="size-5" />
            )}
          </span>
          <span className="min-w-0">
            <strong className="block leading-tight font-bold wrap-anywhere">
              {listing.title || "Untitled listing"}
            </strong>
            {(listing.address || listing.city) && (
              <span className="text-muted-foreground mt-1 block text-xs wrap-anywhere">
                {[listing.address, listing.city].filter(Boolean).join(", ")}
              </span>
            )}
          </span>
        </Link>
        {actionError && (
          <p
            role="alert"
            className="mt-1 text-xs text-rose-700 dark:text-rose-300"
          >
            {actionError}
          </p>
        )}
      </td>
      <td
        role="cell"
        data-label="Monthly rent"
        className="font-semibold tabular-nums"
      >
        ₱{Number(listing.monthly_rent).toLocaleString("en-PH")}
      </td>
      <td role="cell" data-label="Rooms" className="tabular-nums">
        <strong className="font-bold">{listing.available_rooms}</strong>
        {listing.total_rooms ? (
          <span className="text-muted-foreground mt-0.5 block text-[0.71rem] whitespace-nowrap">
            of {listing.total_rooms}
          </span>
        ) : null}
      </td>
      <td role="cell" data-label="Inquiries" className="tabular-nums">
        {isDraft || isArchived ? "–" : (inquiriesCount ?? "–")}
      </td>
      <td role="cell" data-label="Views" className="tabular-nums">
        {isDraft || isArchived ? "–" : (viewsCount ?? "–")}
      </td>
      <td role="cell" data-label="Status" className="status-cell">
        {isDraft || isArchived ? (
          <span
            className={
              isDraft
                ? "bg-accent text-accent-foreground inline-flex rounded-[5px] px-2 py-0.5 text-[0.72rem] font-bold"
                : "bg-subtle text-muted-foreground inline-flex rounded-[5px] px-2 py-0.5 text-[0.72rem] font-bold"
            }
          >
            {isDraft ? "Draft" : "Archived"}
          </span>
        ) : (
          <ListingStatusToggle
            key={listing.availability_status}
            listingId={listing.id}
            listingTitle={listing.title}
            currentStatus={listing.availability_status}
            availableRooms={listing.available_rooms}
          />
        )}
      </td>
      <td role="cell" className="actions-cell">
        <Popover.Root open={menuOpen} onOpenChange={setMenuOpen}>
          <Popover.Trigger
            type="button"
            aria-label={"Actions for " + listing.title}
            className="border-divider hover:bg-subtle focus-visible:outline-ring ml-auto grid size-9 cursor-pointer place-items-center rounded-lg border focus-visible:outline-2 focus-visible:outline-offset-2 pointer-coarse:size-11"
          >
            <Ellipsis aria-hidden="true" className="size-5" />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              aria-label={"Actions for " + listing.title}
              align="end"
              sideOffset={5}
              collisionPadding={10}
              className="border-divider bg-surface text-foreground z-40 grid max-w-[calc(100vw-20px)] min-w-40 gap-0.5 rounded-lg border p-1.5 shadow-lg"
            >
              {!isDraft && (
                <Link
                  href={detailHref}
                  className="listing-menu-option"
                  onClick={() => setMenuOpen(false)}
                >
                  <Eye aria-hidden="true" className="size-4" /> View listing
                </Link>
              )}
              <Link
                href={editHref}
                className="listing-menu-option"
                onClick={() => setMenuOpen(false)}
              >
                <Pencil aria-hidden="true" className="size-4" />{" "}
                {isDraft ? "Edit draft" : "Edit listing"}
              </Link>
              <ShareListingButton listing={listing} variant="menu" />
              <button
                type="button"
                onClick={changeVisibility}
                disabled={pending}
                className="listing-menu-option"
              >
                {pending ? (
                  <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                ) : (
                  <VisibilityIcon aria-hidden="true" className="size-4" />
                )}
                {label}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setDeleteOpen(true);
                }}
                className="listing-menu-option text-danger"
              >
                <Trash2 aria-hidden="true" className="size-4" /> Delete listing
              </button>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
        <DeleteListingModal
          isOpen={deleteOpen}
          listingId={listing.id}
          listingTitle={listing.title}
          onClose={() => setDeleteOpen(false)}
          onSuccess={() => router.refresh()}
        />
      </td>
    </tr>
  );
}
