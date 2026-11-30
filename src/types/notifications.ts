/**
 * Notification types (S3-06, #24, #119, #120).
 */
export type NotificationType =
  | "visit_request_new"
  | "visit_request_confirmed"
  | "visit_request_declined"
  | "visit_request_cancelled"
  | "message_new";

export type NotificationCategory = "visit" | "message";

export interface NotificationItem {
  id: string;
  userId: string;
  type: NotificationType;
  category: NotificationCategory;
  title: string;
  description: string;
  time: string;
  unread: boolean;
  actionUrl?: string;
  actionLabel?: string;
  createdAt: string;
}
