"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Popover, DropdownMenu } from "radix-ui";
import {
  Bell,
  CalendarCheck,
  CheckCheck,
  Ellipsis,
  MessageSquare,
} from "lucide-react";
import {
  markAllNotificationsAsReadAction,
  markNotificationAsReadAction,
} from "@/lib/notifications/actions";
import { cn } from "@/lib/utils";
import type { NotificationItem } from "@/types/notifications";

export interface NotificationPreview {
  items: NotificationItem[];
  unreadCount: number;
  loadFailed: boolean;
}

const filters = ["All", "Unread"] as const;

export default function DashboardNotifications({
  preview,
  href,
}: {
  preview: NotificationPreview;
  href: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<(typeof filters)[number]>("All");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { items, unreadCount, loadFailed } = preview;
  const visible =
    filter === "Unread" ? items.filter((item) => item.unread) : items;

  function markAllRead() {
    startTransition(async () => {
      setError(null);
      try {
        const result = await markAllNotificationsAsReadAction();
        if (!result.ok)
          setError(result.message ?? "Could not mark notifications as read.");
      } catch {
        setError("Could not reach the server. Try again.");
      }
    });
  }

  function openNotification(item: NotificationItem) {
    startTransition(async () => {
      setError(null);
      try {
        if (item.unread) {
          const result = await markNotificationAsReadAction(item.id);
          if (!result.ok) {
            setError(
              result.message ?? "Could not mark the notification as read.",
            );
            return;
          }
        }
        if (item.actionUrl) {
          setOpen(false);
          router.push(item.actionUrl);
        }
      } catch {
        setError("Could not reach the server. Try again.");
      }
    });
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        type="button"
        className="border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring data-[state=open]:bg-accent relative grid size-10 cursor-pointer place-items-center rounded-lg border focus-visible:outline-2 focus-visible:outline-offset-2 pointer-coarse:size-11"
        aria-label={
          unreadCount
            ? "Notifications (" + unreadCount + " unread)"
            : "Notifications"
        }
      >
        <Bell aria-hidden="true" className="size-[18px]" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="border-surface bg-ring absolute top-1.5 right-1.5 size-2.5 rounded-full border-2"
          />
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label="Notifications"
          align="end"
          sideOffset={9}
          collisionPadding={12}
          className="border-divider bg-surface text-foreground z-40 flex max-h-[min(510px,var(--radix-popover-content-available-height))] w-[min(392px,calc(100vw-24px))] flex-col overflow-hidden rounded-xl border shadow-xl"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-2.5 pb-1">
            <h2 className="text-lg font-bold">Notifications</h2>
            <DropdownMenu.Root>
              <DropdownMenu.Trigger
                aria-label="Notification options"
                className="border-divider hover:bg-subtle focus-visible:outline-ring grid size-9 cursor-pointer place-items-center rounded-lg border focus-visible:outline-2 pointer-coarse:size-11"
              >
                <Ellipsis aria-hidden="true" className="size-5" />
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={5}
                  className="border-divider bg-surface text-foreground z-50 rounded-lg border p-1 text-sm shadow-lg"
                >
                  <DropdownMenu.Item
                    disabled={pending || unreadCount === 0}
                    onSelect={markAllRead}
                    className="data-highlighted:bg-accent data-highlighted:text-accent-foreground flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 outline-none data-disabled:cursor-default data-disabled:opacity-50"
                  >
                    <CheckCheck aria-hidden="true" className="size-4" /> Mark
                    all as read
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
          <div className="border-divider flex shrink-0 items-center gap-1.5 border-b px-3 pb-2.5">
            {filters.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={value === filter}
                onClick={() => setFilter(value)}
                className="text-muted-foreground hover:bg-subtle aria-pressed:bg-accent aria-pressed:text-accent-foreground focus-visible:outline-ring min-h-9 cursor-pointer rounded-full px-3 text-sm font-semibold focus-visible:outline-2 pointer-coarse:min-h-11"
              >
                {value}
              </button>
            ))}
            <span
              className="text-muted-foreground ml-auto text-xs"
              aria-live="polite"
            >
              {unreadCount} unread
            </span>
          </div>
          {error && (
            <p
              role="alert"
              className="border-divider border-b px-4 py-2 text-sm text-rose-700 dark:text-rose-300"
            >
              {error}
            </p>
          )}
          <div className="custom-scrollbar min-h-0 overflow-y-auto overscroll-contain">
            {visible.length > 0 ? (
              <ul className="divide-divider divide-y">
                {visible.map((item) => {
                  const Icon =
                    item.category === "message" ? MessageSquare : CalendarCheck;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        disabled={pending}
                        className={cn(
                          "hover:bg-subtle focus-visible:outline-ring grid w-full cursor-pointer grid-cols-[1.25rem_minmax(0,1fr)_0.5rem] gap-2.5 px-4 py-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2",
                          item.unread && "bg-accent/50",
                        )}
                        onClick={() => openNotification(item)}
                      >
                        <Icon
                          aria-hidden="true"
                          className="text-accent-foreground mt-0.5 size-4"
                        />
                        <span className="grid gap-0.5 text-sm wrap-anywhere">
                          <span className="font-semibold">{item.title}</span>
                          <span className="text-muted-foreground">
                            {item.description}
                          </span>
                          <time
                            dateTime={item.createdAt}
                            className="text-muted-foreground text-xs"
                          >
                            {item.time}
                          </time>
                        </span>
                        {item.unread && (
                          <span className="bg-ring mt-1.5 size-2 rounded-full">
                            <span className="sr-only">Unread</span>
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-muted-foreground px-4 py-5 text-sm">
                {loadFailed
                  ? "Could not load notifications."
                  : filter === "Unread"
                    ? "No recent unread notifications."
                    : "No notifications yet."}
              </p>
            )}
          </div>
          <Link
            href={href}
            onClick={() => setOpen(false)}
            className="border-divider text-accent-foreground hover:bg-subtle focus-visible:outline-ring shrink-0 border-t px-4 py-2.5 text-sm font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2"
          >
            View all notifications
          </Link>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
