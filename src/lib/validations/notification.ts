import { z } from "zod";

/**
 * Notification parameter validation (S3-06, #24, #120).
 *
 * Validates notification UUID parameter for mark-read and delete actions.
 */
export const notificationIdSchema = z.object({
  id: z.string().uuid("Invalid notification ID"),
});

export type NotificationIdInput = z.infer<typeof notificationIdSchema>;

export const notificationCursorSchema = notificationIdSchema.extend({
  createdAt: z.iso.datetime({ offset: true }),
});
