"use client";

// A Client Component: it uses the browser's share sheet and clipboard, and
// keeps the menu's state.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, ExternalLink, Link2, Share2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  chooseShareMethod,
  facebookShareUrl,
  isShareableListing,
  listingShareText,
  listingShareUrl,
  type ShareableListing,
  type ShareMethod,
} from "@/lib/share-listing";

const BUTTON_CLASS_NAMES = {
  detail:
    "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:hover:text-zinc-50",
  card: "border-divider bg-surface text-accent-foreground hover:bg-accent focus-visible:outline-ring flex size-9 cursor-pointer items-center justify-center rounded-full border shadow-xs transition-colors focus-visible:outline-2 pointer-coarse:size-11",
  menu: "listing-menu-option",
};

interface ShareListingButtonProps {
  listing: ShareableListing;
  /**
   * - "detail": a Share button for listing pages.
   * - "card": a round icon over a card's photo, next to the heart.
   * - "menu": a Share row in the landlord's listing actions.
   */
  variant?: keyof typeof BUTTON_CLASS_NAMES;
}

// The browser's share and clipboard support don't change while the page is
// open, so there's nothing to subscribe to.
function subscribeToNothing() {
  return () => {};
}

/** How this browser shares (src/lib/share-listing.ts). */
function detectShareMethod(): ShareMethod {
  return chooseShareMethod({
    canNativeShare: typeof navigator.share === "function",
    isTouchScreen: window.matchMedia("(pointer: coarse)").matches,
    canCopy:
      window.isSecureContext &&
      typeof navigator.clipboard?.writeText === "function",
  });
}

function currentOrigin() {
  return window.location.origin;
}

/**
 * Shares a listing's link (S3-14.2, #334): always its public page,
 * `/listings/<id>`, which guests can open (#333).
 * - On a phone: the phone's share sheet (Messenger, Facebook, SMS…).
 * - On a computer: a menu with Copy link and Share on Facebook.
 * - When the page can't copy (not a secure page): the link in a box, to
 *   copy by hand.
 * Not shown for a draft or an archived listing: its link works only for
 * its owner (#275).
 */
export default function ShareListingButton({
  listing,
  variant = "detail",
}: ShareListingButtonProps) {
  // Read from the browser. The server can't know, so its render shows the
  // menu's button, which looks the same as the share sheet's.
  const detectedMethod = useSyncExternalStore(
    subscribeToNothing,
    detectShareMethod,
    () => "menu" as const,
  );
  const origin = useSyncExternalStore(
    subscribeToNothing,
    currentOrigin,
    () => "",
  );

  const [menuOpen, setMenuOpen] = useState(false);
  // The share sheet failed (not just closed): use the menu instead.
  const [shareSheetFailed, setShareSheetFailed] = useState(false);
  // The browser refused to copy: show the link to copy by hand instead.
  const [copyFailed, setCopyFailed] = useState(false);
  // "Link copied", until the menu closes.
  const [copied, setCopied] = useState(false);
  const closeTimer = useRef<number | null>(null);

  // Don't close a menu that's no longer there.
  useEffect(() => {
    return () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    };
  }, []);

  if (!isShareableListing(listing)) {
    return null;
  }

  const url = listingShareUrl(origin, listing.id);
  const method: ShareMethod =
    detectedMethod === "native" && shareSheetFailed ? "menu" : detectedMethod;
  const showLinkBox = method === "manual" || copyFailed;

  const label = `Share ${listing.title}`;
  const buttonClassName = BUTTON_CLASS_NAMES[variant];
  const buttonContent = (
    <>
      <Share2
        aria-hidden="true"
        className={
          variant === "detail"
            ? "size-3.5 text-zinc-500 dark:text-zinc-400"
            : "size-4"
        }
      />
      {variant !== "card" && <span>Share</span>}
    </>
  );

  async function shareWithShareSheet() {
    try {
      await navigator.share({
        title: listing.title,
        text: listingShareText(listing),
        url,
      });
    } catch (error) {
      // Closing the share sheet without picking an app isn't a failure.
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      setShareSheetFailed(true);
      setMenuOpen(true);
    }
  }

  // Opening or closing the menu. Closing also puts "Copy link" back, so
  // the next opening doesn't still say "Link copied".
  function handleOpenChange(open: boolean) {
    setMenuOpen(open);
    if (!open) {
      setCopied(false);
      if (closeTimer.current !== null) {
        window.clearTimeout(closeTimer.current);
        closeTimer.current = null;
      }
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      // Leave "Link copied" up for a moment, then close the menu.
      closeTimer.current = window.setTimeout(
        () => handleOpenChange(false),
        1500,
      );
    } catch {
      setCopyFailed(true);
    }
  }

  // Phones: straight to the share sheet, no menu.
  if (method === "native") {
    return (
      <button
        type="button"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          void shareWithShareSheet();
        }}
        aria-label={label}
        title="Share"
        className={buttonClassName}
      >
        {buttonContent}
      </button>
    );
  }

  const itemClassName =
    "cursor-pointer rounded-lg text-xs font-semibold focus:bg-zinc-100 focus:text-zinc-900 dark:focus:bg-zinc-800 dark:focus:text-zinc-50";

  return (
    <>
      <DropdownMenu
        modal={false}
        open={menuOpen}
        onOpenChange={handleOpenChange}
      >
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            // On a card, a tap on Share mustn't open the card.
            onClick={(event) => event.stopPropagation()}
            aria-label={label}
            title="Share"
            className={buttonClassName}
          >
            {buttonContent}
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="end"
          className="w-64 rounded-xl border-zinc-200 bg-white p-1.5 text-zinc-700 shadow-xl dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
        >
          {showLinkBox ? (
            // The browser won't let the page copy: select the link so it
            // can be copied by hand (long-press on a phone).
            <div className="px-2 py-1.5">
              <label
                htmlFor={`share-link-${listing.id}`}
                className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400"
              >
                Copy this link:
              </label>
              <input
                id={`share-link-${listing.id}`}
                readOnly
                value={url}
                ref={(input) => {
                  if (!input) return;
                  // After the menu has focused itself.
                  const frame = requestAnimationFrame(() => {
                    input.focus();
                    input.select();
                  });
                  return () => cancelAnimationFrame(frame);
                }}
                onFocus={(event) => event.currentTarget.select()}
                // Keep the menu's arrow keys and type-to-search out of the
                // box; Escape and Tab still close or leave the menu.
                onKeyDown={(event) => {
                  if (event.key !== "Escape" && event.key !== "Tab") {
                    event.stopPropagation();
                  }
                }}
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-xs text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>
          ) : (
            <DropdownMenuItem
              onSelect={(event) => {
                // Keep the menu open to show "Link copied".
                event.preventDefault();
                void copyLink();
              }}
              className={itemClassName}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Link2 className="h-3.5 w-3.5" />
              )}
              {copied ? "Link copied" : "Copy link"}
            </DropdownMenuItem>
          )}

          <DropdownMenuItem asChild className={itemClassName}>
            <a
              href={facebookShareUrl(url)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Share on Facebook
            </a>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Says "Link copied" to screen readers too. */}
      <span aria-live="polite" className="sr-only">
        {copied ? "Link copied" : ""}
      </span>
    </>
  );
}
