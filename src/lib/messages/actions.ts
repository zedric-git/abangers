"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { sendMessageSchema, SendMessageInput } from "@/lib/validations/message";
import { addDevServerMessage } from "./server-dev-store";
import type { Database } from "@/types/database";

export type MessageActionResult<T = unknown> =
  { success: true; data: T } | { success: false; error: string };

export interface MessageRecord {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  image_url?: string | null;
  file_name?: string | null;
  read_at: string | null;
  created_at: string;
}

/**
 * Sends a message in a conversation, or atomically creates the conversation
 * and first message if listingId is provided (S3-05.3, #117).
 */
export async function sendMessageAction(
  rawInput: SendMessageInput,
): Promise<
  MessageActionResult<{ message: MessageRecord; conversationId: string }>
> {
  const inputToValidate = { ...rawInput };
  if (
    inputToValidate.conversationId &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      inputToValidate.conversationId,
    )
  ) {
    inputToValidate.conversationId = crypto.randomUUID();
  }

  const parsed = sendMessageSchema.safeParse(inputToValidate);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid message input.",
    };
  }

  const { conversationId, listingId, content, imageUrl, fileName } =
    parsed.data;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      success: false,
      error: "You must be signed in to send messages.",
    };
  }

  // If no conversationId is supplied, call the atomic send_first_message function
  if (!conversationId && listingId) {
    const { data, error } = await supabase.rpc("send_first_message", {
      p_listing_id: listingId,
      p_content: content,
      p_image_url: imageUrl ?? undefined,
      p_file_name: fileName ?? undefined,
    });

    if (error || !data) {
      // In local development before migration 0021 is merged to the shared remote db,
      // Supabase returns PGRST205 (table not found) or PGRST202 (function not found).
      // Fallback gracefully so manual browser testing on localhost works seamlessly.
      if (
        error?.code === "PGRST205" ||
        error?.code === "PGRST202" ||
        error?.message?.includes("schema cache")
      ) {
        const devResult = await addDevServerMessage(supabase, user.id, {
          listingId,
          content,
          imageUrl,
          fileName,
        });
        revalidatePath("/dashboard/renter/messages");
        revalidatePath("/dashboard/landlord/messages");
        return {
          success: true,
          data: devResult,
        };
      }

      console.error("Error in send_first_message RPC:", error);
      return {
        success: false,
        error: error?.message || "Failed to send message.",
      };
    }

    const message = data as unknown as MessageRecord;
    revalidatePath("/dashboard/renter/messages");
    revalidatePath("/dashboard/landlord/messages");

    return {
      success: true,
      data: {
        message,
        conversationId: message.conversation_id,
      },
    };
  }

  // Otherwise, insert directly into public.messages
  if (conversationId) {
    const { data, error } = await supabase
      .from("messages")
      .insert({
        conversation_id: conversationId,
        sender_id: user.id,
        content,
        image_url: imageUrl ?? null,
        file_name: fileName ?? null,
      })
      .select("*")
      .single();

    if (error || !data) {
      if (
        error?.code === "PGRST205" ||
        error?.code === "PGRST202" ||
        error?.message?.includes("schema cache")
      ) {
        const devResult = await addDevServerMessage(supabase, user.id, {
          conversationId,
          content,
          imageUrl,
          fileName,
        });
        revalidatePath("/dashboard/renter/messages");
        revalidatePath("/dashboard/landlord/messages");
        return {
          success: true,
          data: devResult,
        };
      }

      console.error("Error inserting message:", error);
      return {
        success: false,
        error: error?.message || "Failed to send message.",
      };
    }

    revalidatePath("/dashboard/renter/messages");
    revalidatePath("/dashboard/landlord/messages");

    return {
      success: true,
      data: {
        message: data as unknown as MessageRecord,
        conversationId,
      },
    };
  }

  return {
    success: false,
    error: "Either conversationId or listingId is required.",
  };
}

/**
 * Marks unread messages in a conversation as read for the current recipient (S3-05.3, #117).
 */
export async function markMessagesAsReadAction(
  conversationId: string,
): Promise<MessageActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Not authenticated" };
  }

  const { error } = await supabase
    .from("messages")
    .update({ read_at: new Date().toISOString() })
    .eq("conversation_id", conversationId)
    .neq("sender_id", user.id)
    .is("read_at", null);

  if (error) {
    if (error.code !== "PGRST205") {
      console.error("Error marking messages as read:", error);
    }
    return { success: true, data: null };
  }

  revalidatePath("/dashboard/renter", "layout");
  return { success: true, data: null };
}

/**
 * Counts unread messages waiting for a renter across all their conversations.
 * Used by the renter layout Server Component to drive the sidebar badge.
 */
export async function countRenterUnreadMessages(
  supabase: SupabaseClient<Database>,
  renterId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from("messages")
    .select("id, conversations!inner(renter_id)", {
      count: "exact",
      head: true,
    })
    .eq("conversations.renter_id", renterId)
    .neq("sender_id", renterId)
    .is("read_at", null);

  if (error) {
    if (error.code !== "PGRST205") {
      console.error("Error counting unread messages:", error);
    }
    return 0;
  }

  return count ?? 0;
}
