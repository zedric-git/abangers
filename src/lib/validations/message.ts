import { z } from "zod";

/**
 * Message validation (S3-05.3, #117, #329).
 *
 * Matches the CHECK constraints in:
 * - 0021_create_conversations_and_messages.sql
 * - 0023_create_chat_attachments_bucket_and_columns.sql
 */
export const MAX_MESSAGE_CONTENT_LENGTH = 2000;
export const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

export type AllowedAttachmentMimeType =
  (typeof ALLOWED_ATTACHMENT_MIME_TYPES)[number];

export const sendMessageSchema = z
  .object({
    conversationId: z.string().uuid("Invalid conversation ID").optional(),
    listingId: z.string().uuid("Invalid listing ID").optional(),
    content: z
      .string()
      .trim()
      .max(
        MAX_MESSAGE_CONTENT_LENGTH,
        `Message cannot exceed ${MAX_MESSAGE_CONTENT_LENGTH} characters`,
      )
      .default(""),
    storagePath: z.string().trim().optional(),
    fileName: z.string().trim().optional(),
  })
  .refine((data) => Boolean(data.conversationId || data.listingId), {
    message: "Either conversationId or listingId must be provided",
    path: ["conversationId"],
  })
  .refine(
    (data) =>
      Boolean(data.content && data.content.length > 0) ||
      Boolean(data.storagePath),
    {
      message: "Message must contain either text content or an attachment",
      path: ["content"],
    },
  )
  .refine(
    (data) => {
      if (data.storagePath) {
        return Boolean(data.fileName && data.fileName.length > 0);
      }
      return true;
    },
    {
      message: "File name is required when an attachment is provided",
      path: ["fileName"],
    },
  );

export type SendMessageInput = z.infer<typeof sendMessageSchema>;
