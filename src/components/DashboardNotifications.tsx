"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Popover, DropdownMenu } from "radix-ui";
import {
  Bell,
  CalendarCheck,
  CheckCheck,
  Ellipsis,
  MessageSquare,
  X,
} from "lucide-react";
import {
  deleteNotificationAction,
  loadOlderNotificationsAction,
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
}: {
  preview: NotificationPreview;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<(typeof filters)[number]>("All");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { items, unreadCount, loadFailed } = preview;
  const [olderItems, setOlderItems] = useState<NotificationItem[]>([]);
  const [moreHistory, setMoreHistory] = useState(true);
  const historyRef = useRef<HTMLDivElement>(null);
  const loadingOlder = useRef(false);
  const knownIds = new Set(items.map((item) => item.id));
  const history = [
    ...items,
    ...olderItems.filter((item) => !knownIds.has(item.id)),
  ];
  const visible =
    filter === "Unread" ? history.filter((item) => item.unread) : history;
  const hasMore = moreHistory && !loadFailed && items.length >= 30;

  function loadOlder() {
    const last = history.at(-1);
    if (!hasMore || !last || loadingOlder.current || pending) return;
    loadingOlder.current = true;
    startTransition(async () => {
      setError(null);
      try {
        const result = await loadOlderNotificationsAction({
          id: last.id,
          createdAt: last.createdAt,
        });
        if (!result.ok) {
          setError("Could not load older notifications. Try again.");
          return;
        }
        setOlderItems((current) => {
          const loaded = new Set(current.map((item) => item.id));
          return [
            ...current,
            ...result.items.filter((item) => !loaded.has(item.id)),
          ];
        });
        setMoreHistory(result.hasMore);
      } catch {
        setError("Could not load older notifications. Try again.");
      } finally {
        loadingOlder.current = false;
      }
    });
  }

  function dismissNotification(id: string) {
    startTransition(async () => {
      setError(null);
      try {
        const result = await deleteNotificationAction(id);
        if (!result.ok) {
          setError(result.message ?? "Could not dismiss the notification.");
          return;
        }
        setOlderItems((current) => current.filter((item) => item.id !== id));
        historyRef.current?.focus({ preventScroll: true });
      } catch {
        setError("Could not reach the server. Try again.");
      }
    });
  }

  function markAllRead() {
    startTransition(async () => {
      setError(null);
      try {
        const result = await markAllNotificationsAsReadAction();
        if (!result.ok) {
          setError(result.message ?? "Could not mark notifications as read.");
          return;
        }
        setOlderItems((current) =>
          current.map((item) => ({ ...item, unread: false })),
        );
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
        setOlderItems((current) =>
          current.map((row) =>
            row.id === item.id ? { ...row, unread: false } : row,
          ),
        );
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
        className="btn-surface-depth border-divider bg-surface text-foreground hover:border-accent-foreground hover:bg-subtle focus-visible:outline-ring data-[state=open]:bg-accent relative grid size-10 cursor-pointer place-items-center rounded-lg border focus-visible:outline-2 focus-visible:outline-offset-2 pointer-coarse:size-11"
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
          className="surface-elevated ab-popover-enter border-divider bg-surface text-foreground z-40 flex max-h-[min(510px,var(--radix-popover-content-available-height))] w-[min(392px,calc(100vw-24px))] flex-col overflow-hidden rounded-xl border"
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
                onClick={() => {
                  setFilter(value);
                  if (historyRef.current) historyRef.current.scrollTop = 0;
                }}
                className="text-muted-foreground hover:bg-subtle aria-pressed:bg-accent aria-pressed:text-accent-foreground focus-visible:outline-ring min-h-9 cursor-pointer rounded-full px-3 text-sm font-semibold focus-visible:outline-2 pointer-coarse:min-h-11"
              >
                {value}
              </button>
            ))}
            <span
              className="text-muted-foreground ml-auto text-xs tabular-nums"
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
          <div
            ref={historyRef}
            tabIndex={0}
            aria-label="Notification history"
            className="custom-scrollbar focus-visible:outline-ring min-h-0 overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2"
            onScroll={(event) => {
              const area = event.currentTarget;
              if (area.scrollHeight - area.scrollTop - area.clientHeight < 48)
                loadOlder();
            }}
          >
            {visible.length > 0 ? (
              <ul className="divide-divider divide-y">
                {visible.map((item) => {
                  const Icon =
                    item.category === "message" ? MessageSquare : CalendarCheck;
                  return (
                    <li
                      key={item.id}
                      className={cn(
                        "group flex items-start gap-1",
                        item.unread && "bg-accent/50",
                      )}
                    >
                      <button
                        type="button"
                        disabled={pending}
                        className="hover:bg-subtle focus-visible:outline-ring grid min-w-0 flex-1 cursor-pointer grid-cols-[1.25rem_minmax(0,1fr)_0.5rem] gap-2.5 py-3 pl-4 text-left focus-visible:outline-2 focus-visible:-outline-offset-2"
                        onClick={() => openNotification(item)}
                      >
                        <Icon
                          aria-hidden="true"
                          className={cn(
                            "mt-0.5 size-4",
                            item.category === "visit"
                              ? "text-good"
                              : "text-accent-foreground",
                          )}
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
                      <button
                        type="button"
                        disabled={pending}
                        aria-label={"Dismiss " + item.title}
                        title="Dismiss notification"
                        onClick={() => dismissNotification(item.id)}
                        className="notification-dismiss-btn text-muted-foreground hover:bg-surface hover:text-foreground focus-visible:outline-ring mt-1.5 mr-1.5 grid size-8 shrink-0 cursor-pointer place-items-center rounded-md focus-visible:outline-2 pointer-coarse:size-11"
                      >
                        <X className="size-4" aria-hidden="true" />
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
                    ? hasMore
                      ? "No unread notifications in this part of your history."
                      : "You are all caught up."
                    : "No notifications yet."}
              </p>
            )}
            {hasMore && (
              <button
                type="button"
                disabled={pending}
                onClick={loadOlder}
                className="border-divider text-accent-foreground hover:bg-subtle w-full cursor-pointer border-t px-4 py-2.5 text-left text-sm font-semibold disabled:opacity-60"
              >
                {pending ? "Please wait…" : "Load older notifications"}
              </button>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
