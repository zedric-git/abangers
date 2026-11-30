"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarCheck,
  MessageSquare,
  CheckCircle2,
  Trash2,
  Clock,
  ArrowRight,
  Bell,
  AlertCircle,
} from "lucide-react";
import type { NotificationItem } from "@/types/notifications";
import {
  markNotificationAsReadAction,
  markAllNotificationsAsReadAction,
  deleteNotificationAction,
} from "@/lib/notifications/actions";

interface RenterNotificationsViewProps {
  initialNotifications: NotificationItem[];
  loadError?: boolean;
}

export default function RenterNotificationsView({
  initialNotifications,
  loadError = false,
}: RenterNotificationsViewProps) {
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

  // Notification click: marks as read and navigates
  const handleNotificationClick = async (item: NotificationItem) => {
    if (item.unread) {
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
    }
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
        return <CalendarCheck className="h-5 w-5" />;
      case "message":
        return <MessageSquare className="h-5 w-5" />;
    }
  };

  const getCategoryStyle = (category: NotificationItem["category"]) => {
    switch (category) {
      case "visit":
        return "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300";
      case "message":
        return "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300";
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
    <div className="w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium">
            <span className="text-zinc-400 dark:text-zinc-500">Renter</span>
            <span className="text-zinc-400 dark:text-zinc-500">/</span>
            <span className="font-semibold text-purple-600 dark:text-purple-400">
              Notifications
            </span>
          </div>
          <div className="mt-1 flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Notifications & Alerts
            </h1>
            {unreadCount > 0 && (
              <span className="inline-flex items-center rounded-full bg-purple-500/10 px-2.5 py-0.5 text-xs font-bold text-purple-600 dark:text-purple-400">
                {unreadCount} Unread
              </span>
            )}
          </div>
        </div>

        {/* Global Action Button */}
        {unreadCount > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleMarkAllAsRead}
              disabled={isProcessing}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 shadow-2xs hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
              Mark all as read
            </button>
          </div>
        )}
      </div>

      {/* Action Error Banner */}
      {actionError && (
        <div className="flex items-center justify-between gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Load Error Banner */}
      {loadError && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-medium text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>Unable to load notifications right now.</span>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: "all", label: "All" },
          { id: "unread", label: "Unread" },
          { id: "visit", label: "Visits" },
          { id: "message", label: "Messages" },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id as typeof filter)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
              filter === f.id
                ? "bg-purple-600 text-white"
                : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Notifications List (Suppressed on Load Error) */}
      {!loadError &&
        (filtered.length > 0 ? (
          <div className="space-y-3">
            {filtered.map((item) => (
              <div
                key={item.id}
                onClick={() => handleNotificationClick(item)}
                className={`group relative flex cursor-pointer flex-col gap-3 rounded-2xl border p-4.5 transition-all sm:flex-row sm:items-center sm:justify-between ${
                  item.unread
                    ? "border-purple-200 bg-purple-50/20 hover:border-purple-300 dark:border-purple-900/40 dark:bg-purple-950/15 dark:hover:border-purple-800"
                    : "border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
                }`}
              >
                <div className="flex items-start gap-3.5">
                  {/* Category Icon */}
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${getCategoryStyle(
                      item.category,
                    )}`}
                  >
                    {getCategoryIcon(item.category)}
                  </div>

                  {/* Content */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                        {item.title}
                      </h3>
                      {item.unread && (
                        <span className="h-2 w-2 rounded-full bg-purple-600 dark:bg-purple-400" />
                      )}
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300">
                      {item.description}
                    </p>
                    <div className="flex items-center gap-1 text-[11px] text-zinc-400">
                      <Clock className="h-3 w-3" />
                      {item.time}
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2 self-end sm:self-center">
                  {item.actionUrl && (
                    <Link
                      href={item.actionUrl}
                      onClick={async (e) => {
                        e.stopPropagation();
                        if (item.unread) {
                          const previous = notifications;
                          setNotifications((prev) =>
                            prev.map((n) =>
                              n.id === item.id ? { ...n, unread: false } : n,
                            ),
                          );
                          try {
                            const res = await markNotificationAsReadAction(
                              item.id,
                            );
                            if (!res.ok) {
                              setNotifications(previous);
                              setActionError(
                                res.message ||
                                  "Could not mark notification as read.",
                              );
                            }
                          } catch {
                            setNotifications(previous);
                            setActionError(
                              "Unable to reach the server. Please try again.",
                            );
                          }
                        }
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-purple-600 px-3.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-purple-700 focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 focus:outline-none"
                    >
                      {item.actionLabel || "View"}
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  )}
                  <button
                    type="button"
                    title="Delete notification"
                    onClick={(e) => handleDelete(item.id, e)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-400 shadow-2xs hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-rose-900/40 dark:hover:bg-rose-950/20 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-zinc-200 bg-white py-14 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-50 text-purple-600 dark:bg-purple-950/50 dark:text-purple-400">
              <Bell className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-zinc-900 dark:text-zinc-100">
              {emptyContent.title}
            </h3>
            <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">
              {emptyContent.description}
            </p>
          </div>
        ))}
    </div>
  );
}
