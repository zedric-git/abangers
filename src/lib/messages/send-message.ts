import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  sendMessageSchema,
  type SendMessageInput,
} from "@/lib/validations/message";

export type SendMessageReason =
  | "not_signed_in"
  | "invalid_input"
  | "not_allowed"
  | "listing_not_found"
  | "send_failed";

export interface SentMessageData {
  message: {
    id: string;
    conversation_id: string;
    sender_id: string;
    content: string;
    read_at: string | null;
    created_at: string;
  };
  conversationId: string;
}

export type SendMessageResult =
  | { ok: true; data: SentMessageData }
  | { ok: false; reason: SendMessageReason; message: string };

const REASON_MESSAGES: Record<SendMessageReason, string> = {
  not_signed_in: "You must be signed in to send messages.",
  invalid_input: "Invalid message input.",
  not_allowed: "You don't have permission to message in this conversation.",
  listing_not_found:
    "The listing could not be found or is no longer available.",
  send_failed: "We couldn't send your message. Please try again.",
};

/**
 * Sends a message in an existing conversation or calls send_first_message
 * to atomically initialize the thread if listingId is given (S3-05.3, #117).
 *
 * Returns friendly error reasons instead of exposing raw database messages.
 */
export async function sendMessage(
  supabase: SupabaseClient<Database>,
  userId: string | null | undefined,
  rawInput: SendMessageInput,
): Promise<SendMessageResult> {
  if (!userId) {
    return {
      ok: false,
      reason: "not_signed_in",
      message: REASON_MESSAGES.not_signed_in,
    };
  }

  const parsed = sendMessageSchema.safeParse(rawInput);
  if (!parsed.success) {
    const errorMsg =
      parsed.error.issues[0]?.message ?? REASON_MESSAGES.invalid_input;
    return { ok: false, reason: "invalid_input", message: errorMsg };
  }

  const { conversationId, listingId, content } = parsed.data;

  // 1. Initial message in a new thread
  if (!conversationId && listingId) {
    const { data, error } = await supabase.rpc("send_first_message", {
      p_listing_id: listingId,
      p_content: content,
    });

    if (error || !data) {
      if (error?.code === "23503") {
        return {
          ok: false,
          reason: "listing_not_found",
          message: REASON_MESSAGES.listing_not_found,
        };
      }
      if (error?.code === "42501") {
        return {
          ok: false,
          reason: "not_allowed",
          message: REASON_MESSAGES.not_allowed,
        };
      }
      return {
        ok: false,
        reason: "send_failed",
        message: REASON_MESSAGES.send_failed,
      };
    }

    return {
      ok: true,
      data: {
        message: {
          id: data.id,
          conversation_id: data.conversation_id,
          sender_id: data.sender_id,
          content: data.content,
          read_at: data.read_at,
          created_at: data.created_at,
        },
        conversationId: data.conversation_id,
      },
    };
  }

  // 2. Follow-up message in an existing thread
  if (conversationId) {
    const { data, error } = await supabase
      .from("messages")
      .insert({
        conversation_id: conversationId,
        sender_id: userId,
        content,
      })
      .select("id, conversation_id, sender_id, content, read_at, created_at")
      .single();

    if (error || !data) {
      if (error?.code === "42501") {
        return {
          ok: false,
          reason: "not_allowed",
          message: REASON_MESSAGES.not_allowed,
        };
      }
      return {
        ok: false,
        reason: "send_failed",
        message: REASON_MESSAGES.send_failed,
      };
    }

    return {
      ok: true,
      data: {
        message: data,
        conversationId,
      },
    };
  }

  return {
    ok: false,
    reason: "invalid_input",
    message: REASON_MESSAGES.invalid_input,
  };
}
