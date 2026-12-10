"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarCheck,
  MessageSquare,
  CheckCheck,
  X,
  ArrowRight,
  AlertCircle,
} from "lucide-react";
import type { NotificationItem } from "@/types/notifications";
import {
  markNotificationAsReadAction,
  markAllNotificationsAsReadAction,
  deleteNotificationAction,
} from "@/lib/notifications/actions";

interface LandlordNotificationsViewProps {
  initialNotifications: NotificationItem[];
  loadError?: boolean;
}

export default function LandlordNotificationsView({
  initialNotifications,
  loadError = false,
}: LandlordNotificationsViewProps) {
  const router = useRouter();
  const [notifications, setNotifications] =
    useState<NotificationItem[]>(initialNotifications);
  const [filter, setFilter] = useState<"all" | "unread" | "visit" | "message">(
    "all",
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Sync state if server revalidates initialNotifications
  const [prevProps, setPrevProps] = useState({
    notifications: initialNotifications,
  });
  if (prevProps.notifications !== initialNotifications) {
    setPrevProps({ notifications: initialNotifications });
    setNotifications(initialNotifications);
  }

  const unreadCount = notifications.filter((n) => n.unread).length;

  const filtered = notifications.filter((n) => {
    if (filter === "unread") return n.unread;
    if (filter === "visit") return n.category === "visit";
    if (filter === "message") return n.category === "message";
    return true;
  });

  // Mark all as read with optimistic rollback and error message
  const handleMarkAllAsRead = async () => {
    if (unreadCount === 0 || isProcessing) return;
    setIsProcessing(true);
    setActionError(null);
    const previous = notifications;
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));

    try {
      const res = await markAllNotificationsAsReadAction();
      if (!res.ok) {
        setNotifications(previous);
        setActionError(
          res.message || "Failed to mark all as read. Please try again.",
        );
      } else {
        router.refresh();
      }
    } catch {
      setNotifications(previous);
      setActionError("Unable to reach the server. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  // Mark single notification as read with optimistic rollback and error message
  const markAsRead = async (item: NotificationItem) => {
    if (!item.unread) return;
    const previous = notifications;
    setNotifications((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, unread: false } : n)),
    );
    try {
      const res = await markNotificationAsReadAction(item.id);
      if (!res.ok) {
        setNotifications(previous);
        setActionError(res.message || "Could not mark notification as read.");
      }
    } catch {
      setNotifications(previous);
      setActionError("Unable to reach the server. Please try again.");
    }
  };

  // Notification click: marks as read and navigates
  const handleNotificationClick = async (item: NotificationItem) => {
    await markAsRead(item);
    if (item.actionUrl) {
      router.push(item.actionUrl);
    }
  };

  // Delete single notification with optimistic rollback and error message
  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setActionError(null);
    const previous = notifications;
    setNotifications((prev) => prev.filter((n) => n.id !== id));

    try {
      const res = await deleteNotificationAction(id);
      if (!res.ok) {
        setNotifications(previous);
        setActionError(res.message || "Could not delete notification.");
      } else {
        router.refresh();
      }
    } catch {
      setNotifications(previous);
      setActionError("Unable to reach the server. Please try again.");
    }
  };

  const getCategoryIcon = (category: NotificationItem["category"]) => {
    switch (category) {
      case "visit":
        return (
          <CalendarCheck className="text-good size-4" aria-hidden="true" />
        );
      case "message":
        return (
          <MessageSquare
            className="text-accent-foreground size-4"
            aria-hidden="true"
          />
        );
    }
  };

  const getEmptyStateContent = () => {
    switch (filter) {
      case "unread":
        return {
          title: "No unread notifications",
          description: "You're all caught up with your latest updates.",
        };
      case "visit":
        return {
          title: "No visit updates yet",
          description:
            "Updates about scheduled visit requests will appear here.",
        };
      case "message":
        return {
          title: "No message notifications yet",
          description: "New direct messages from chats will appear here.",
        };
      default:
        return {
          title: "No notifications yet. You're all caught up!",
          description: "New alerts and updates will appear here.",
        };
    }
  };

  const emptyContent = getEmptyStateContent();

  return (
    <div className="w-full space-y-4">
      <h1 className="sr-only">Notifications</h1>

      {unreadCount > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleMarkAllAsRead}
            disabled={isProcessing}
            className="border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[41px] cursor-pointer items-center gap-2 rounded-lg border px-3.5 text-[0.82rem] font-bold transition-colors focus-visible:outline-2 disabled:opacity-50 pointer-coarse:min-h-11"
          >
            <CheckCheck className="size-4" aria-hidden="true" />
            Mark all as read
          </button>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="bg-danger-bg text-danger flex items-center justify-between gap-2.5 rounded-lg px-4 py-3 text-sm"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="cursor-pointer text-xs font-bold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="bg-warn-bg text-warn flex items-center gap-2.5 rounded-lg px-4 py-3 text-sm"
        >
          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          <span>Unable to load notifications right now.</span>
        </div>
      )}

      <section
        aria-label="Notification history"
        className="border-divider bg-surface rounded-xl border"
      >
        <div className="border-divider flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2.5">
          <div
            role="group"
            aria-label="Filter notifications"
            className="flex flex-wrap items-center gap-1"
          >
            {[
              { id: "all", label: "All" },
              { id: "unread", label: "Unread" },
              { id: "visit", label: "Visits" },
              { id: "message", label: "Messages" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id as typeof filter)}
                className="text-muted-foreground hover:bg-subtle hover:text-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground focus-visible:outline-ring min-h-9 cursor-pointer rounded-full px-3 text-[0.81rem] font-semibold transition-colors focus-visible:outline-2 pointer-coarse:min-h-11"
              >
                {f.label}
              </button>
            ))}
          </div>
          <span
            className="text-muted-foreground text-xs tabular-nums"
            aria-live="polite"
          >
            {unreadCount} unread
          </span>
        </div>

        {!loadError &&
          (filtered.length > 0 ? (
            <ul className="divide-divider divide-y">
              {filtered.map((item) => (
                <li
                  key={item.id}
                  onClick={() => handleNotificationClick(item)}
                  className={`group flex cursor-pointer flex-col gap-3 px-4 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                    item.unread
                      ? "bg-accent/45 hover:bg-accent/65"
                      : "hover:bg-subtle/60"
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="mt-0.5 grid size-7 shrink-0 place-items-center">
                      {getCategoryIcon(item.category)}
                    </span>

                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-bold">{item.title}</h2>
                        {item.unread && (
                          <span
                            className="bg-ring size-2 shrink-0 rounded-full"
                            aria-label="Unread"
                          />
                        )}
                      </div>
                      <p className="text-muted-foreground text-xs">
                        {item.description}
                      </p>
                      <time
                        dateTime={item.createdAt}
                        className="text-muted-foreground block text-[0.72rem]"
                      >
                        {item.time}
                      </time>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                    {item.actionUrl && (
                      <Link
                        href={item.actionUrl}
                        onClick={(e) => {
                          e.stopPropagation();
                          void markAsRead(item);
                        }}
                        className="border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition-colors focus-visible:outline-2"
                      >
                        {item.actionLabel || "View"}
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    )}
                    <button
                      type="button"
                      title="Dismiss notification"
                      aria-label={"Dismiss " + item.title}
                      onClick={(e) => handleDelete(item.id, e)}
                      className="text-muted-foreground hover:bg-surface hover:text-foreground focus-visible:outline-ring grid size-9 cursor-pointer place-items-center rounded-lg transition-colors focus-visible:outline-2 pointer-coarse:size-11"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="grid justify-items-center gap-1.5 px-4 py-10 text-center">
              <h3 className="text-base font-bold">{emptyContent.title}</h3>
              <p className="text-muted-foreground text-sm">
                {emptyContent.description}
              </p>
            </div>
          ))}
      </section>
    </div>
  );
}
