"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { SendMessageInput } from "@/lib/validations/message";
import { sendMessage, type SendMessageResult } from "./send-message";
import type { Database } from "@/types/database";

export type { SendMessageResult, SendMessageReason } from "./send-message";

/**
 * Server action to send a message in a conversation, or atomically initialize
 * a new conversation thread if listingId is provided (S3-05.3, #117).
 */
export async function sendMessageAction(
  rawInput: SendMessageInput,
): Promise<SendMessageResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const result = await sendMessage(supabase, user?.id, rawInput);

  if (result.ok) {
    revalidatePath("/dashboard/renter/messages");
    revalidatePath("/dashboard/landlord/messages");
    revalidatePath("/dashboard/renter", "layout");
  }

  return result;
}

/**
 * Server action to mark messages in a conversation as read by the recipient.
 */
export async function markMessagesAsReadAction(
  conversationId: string,
): Promise<{ ok: boolean; message?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Not signed in." };
  }

  const { error } = await supabase
    .from("messages")
    .update({ read_at: new Date().toISOString() })
    .eq("conversation_id", conversationId)
    .neq("sender_id", user.id)
    .is("read_at", null);

  if (error) {
    return { ok: false, message: "Could not mark messages as read." };
  }

  revalidatePath("/dashboard/renter/messages");
  revalidatePath("/dashboard/landlord/messages");
  revalidatePath("/dashboard/renter", "layout");
  return { ok: true };
}

/**
 * Ensures a conversation row exists between the signed-in renter and listing's landlord.
 * Used so the storage RLS policy can verify conversation membership when uploading attachments (#329).
 */
export async function ensureConversationAction(
  listingId: string,
): Promise<{ ok: boolean; conversationId?: string; message?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Not signed in." };
  }

  // Check if conversation already exists
  const { data: existing } = await supabase
    .from("conversations")
    .select("id")
    .eq("listing_id", listingId)
    .eq("renter_id", user.id)
    .maybeSingle();

  if (existing?.id) {
    return { ok: true, conversationId: existing.id };
  }

  // Fetch listing landlord
  const { data: listing, error: listError } = await supabase
    .from("listings")
    .select("landlord_id")
    .eq("id", listingId)
    .maybeSingle();

  if (listError || !listing) {
    return { ok: false, message: "Listing not found." };
  }

  const { data: created, error: createError } = await supabase
    .from("conversations")
    .insert({
      listing_id: listingId,
      renter_id: user.id,
      landlord_id: listing.landlord_id,
    })
    .select("id")
    .single();

  if (createError || !created) {
    return { ok: false, message: "Could not initialize conversation." };
  }

  return { ok: true, conversationId: created.id };
}

/**
 * Creates a 10-minute short-lived signed URL for an attachment in chat-attachments.
 */
export async function getAttachmentSignedUrlAction(
  storagePath: string,
): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from("chat-attachments")
    .createSignedUrl(storagePath, 600);

  if (error || !data) {
    return null;
  }

  return data.signedUrl;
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
