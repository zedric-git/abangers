import { z } from "zod";

/**
 * Message validation (S3-05.3, #117).
 *
 * Matches the CHECK constraints in supabase/migrations/0021_create_conversations_and_messages.sql:
 * - message_has_content: char_length(btrim(content)) > 0
 * - message_content_length: char_length(content) <= 2000
 */
export const MAX_MESSAGE_CONTENT_LENGTH = 2000;

export const sendMessageSchema = z
  .object({
    conversationId: z.string().uuid("Invalid conversation ID").optional(),
    listingId: z.string().uuid("Invalid listing ID").optional(),
    content: z
      .string()
      .trim()
      .min(1, "Message cannot be empty")
      .max(
        MAX_MESSAGE_CONTENT_LENGTH,
        `Message cannot exceed ${MAX_MESSAGE_CONTENT_LENGTH} characters`,
      ),
  })
  .refine((data) => Boolean(data.conversationId || data.listingId), {
    message: "Either conversationId or listingId must be provided",
    path: ["conversationId"],
  });

export type SendMessageInput = z.infer<typeof sendMessageSchema>;
