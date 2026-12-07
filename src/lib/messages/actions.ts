"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { SendMessageInput } from "@/lib/validations/message";
import { sendMessage, type SendMessageResult } from "./send-message";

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
