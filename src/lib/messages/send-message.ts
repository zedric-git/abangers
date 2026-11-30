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
    storage_path?: string | null;
    file_name?: string | null;
    file_url?: string | null;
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
 * to atomically initialize the thread if listingId is given (S3-05.3, #117, #329).
 *
 * Supports photo and document attachments stored in the private chat-attachments bucket.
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

  const { conversationId, listingId, content, storagePath, fileName } =
    parsed.data;

  // 1. Initial message in a new thread
  if (!conversationId && listingId) {
    let rpcRes = await (
      supabase.rpc as unknown as (
        fn: string,
        args: {
          p_listing_id: string;
          p_content: string | null;
          p_storage_path: string | null;
          p_file_name: string | null;
        },
      ) => Promise<{
        data: unknown;
        error: { code?: string; message?: string } | null;
      }>
    )("send_first_message", {
      p_listing_id: listingId,
      p_content: content ?? null,
      p_storage_path: storagePath ?? null,
      p_file_name: fileName ?? null,
    });

    // If unmigrated remote DB does not recognize 4-arg RPC, fallback to 2-arg baseline RPC
    if (
      rpcRes.error &&
      (rpcRes.error.code === "42883" ||
        rpcRes.error.message?.includes("p_storage_path") ||
        rpcRes.error.message?.includes("send_first_message"))
    ) {
      rpcRes = await (
        supabase.rpc as unknown as (
          fn: string,
          args: Record<string, unknown>,
        ) => typeof rpcRes
      )("send_first_message", {
        p_listing_id: listingId,
        p_content: content || "",
      });
    }

    const { data, error } = rpcRes;
    const rpcData = data as
      | {
          id: string;
          conversation_id: string;
          created_at?: string;
        }
      | null
      | undefined;

    if (error || !rpcData) {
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

    let fileUrl: string | null = null;
    if (storagePath) {
      const { data: signed } = await supabase.storage
        .from("chat-attachments")
        .createSignedUrl(storagePath, 600);
      fileUrl = signed?.signedUrl ?? null;
    }

    return {
      ok: true,
      data: {
        message: {
          id: rpcData.id,
          conversation_id: rpcData.conversation_id,
          sender_id: userId,
          content: content || "",
          storage_path: storagePath ?? null,
          file_name: fileName ?? null,
          file_url: fileUrl,
          read_at: null,
          created_at: rpcData.created_at || new Date().toISOString(),
        },
        conversationId: rpcData.conversation_id,
      },
    };
  }

  // 2. Follow-up message in an existing thread
  if (conversationId) {
    const insertPayload: Database["public"]["Tables"]["messages"]["Insert"] = {
      conversation_id: conversationId,
      sender_id: userId,
      content: content || "",
      ...(storagePath ? { storage_path: storagePath } : {}),
      ...(fileName ? { file_name: fileName } : {}),
    };

    const insertRes = await supabase
      .from("messages")
      .insert(insertPayload)
      .select(
        "id, conversation_id, sender_id, content, storage_path, file_name, read_at, created_at",
      )
      .single();

    type MessageSelectRow = {
      id: string;
      conversation_id: string;
      sender_id: string;
      content: string | null;
      storage_path?: string | null;
      file_name?: string | null;
      read_at: string | null;
      created_at: string;
    };

    let finalData: MessageSelectRow | null = insertRes.data;
    let finalError = insertRes.error;

    // If unmigrated remote DB does not have storage_path or file_name columns, fallback to baseline
    if (
      insertRes.error &&
      (insertRes.error.code === "42703" ||
        insertRes.error.message?.includes("storage_path") ||
        insertRes.error.message?.includes("file_name"))
    ) {
      const fallbackRes = await supabase
        .from("messages")
        .insert({
          conversation_id: conversationId,
          sender_id: userId,
          content: content || "",
        })
        .select("id, conversation_id, sender_id, content, read_at, created_at")
        .single();
      finalData = fallbackRes.data as MessageSelectRow | null;
      finalError = fallbackRes.error;
    }

    if (finalError || !finalData) {
      if (finalError?.code === "42501") {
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

    let fileUrl: string | null = null;
    if (finalData.storage_path) {
      const { data: signed } = await supabase.storage
        .from("chat-attachments")
        .createSignedUrl(finalData.storage_path, 600);
      fileUrl = signed?.signedUrl ?? null;
    }

    return {
      ok: true,
      data: {
        message: {
          ...finalData,
          content: finalData.content ?? "",
          file_url: fileUrl,
        },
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
