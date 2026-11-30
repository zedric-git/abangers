import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  MAX_ATTACHMENT_SIZE,
} from "@/lib/validations/message";

export interface UploadAttachmentResultSuccess {
  ok: true;
  storagePath: string;
  fileName: string;
}

export interface UploadAttachmentResultError {
  ok: false;
  message: string;
  error: string;
}

export type UploadAttachmentResult =
  UploadAttachmentResultSuccess | UploadAttachmentResultError;

/**
 * Validates and uploads a photo or document attachment to the private chat-attachments bucket (#329).
 * Path: <conversationId>/<uniqueId>-<sanitizedFileName>
 */
export async function uploadChatAttachment(
  supabase: SupabaseClient,
  conversationId: string,
  file: File,
): Promise<UploadAttachmentResult> {
  if (!conversationId) {
    const msg = "Missing conversation ID.";
    return { ok: false, message: msg, error: msg };
  }

  if (file.size > MAX_ATTACHMENT_SIZE) {
    const msg = `File size exceeds the 10 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`;
    return { ok: false, message: msg, error: msg };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if (!ALLOWED_ATTACHMENT_MIME_TYPES.includes(file.type as any)) {
    const msg =
      "Only JPEG, PNG, WebP images and PDF documents are allowed as attachments.";
    return { ok: false, message: msg, error: msg };
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const uniquePrefix =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : Math.random().toString(36).substring(2, 12);
  const storagePath = `${conversationId}/${uniquePrefix}-${safeName}`;

  const { error } = await supabase.storage
    .from("chat-attachments")
    .upload(storagePath, file, {
      upsert: false,
      contentType: file.type,
    });

  if (error) {
    console.error("Storage upload error:", error);
    const msg = "Could not upload file to storage. Please try again.";
    return {
      ok: false,
      message: msg,
      error: msg,
    };
  }

  return {
    ok: true,
    storagePath,
    fileName: file.name,
  };
}
