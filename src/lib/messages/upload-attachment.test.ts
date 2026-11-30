import { describe, expect, it, vi } from "vitest";
import { uploadChatAttachment } from "./upload-attachment";
import { MAX_ATTACHMENT_SIZE } from "@/lib/validations/message";
import type { SupabaseClient } from "@supabase/supabase-js";

describe("uploadChatAttachment", () => {
  it("fails if conversationId is empty", async () => {
    const fakeFile = new File(["test"], "test.jpg", { type: "image/jpeg" });
    const fakeClient = {} as unknown as SupabaseClient;

    const result = await uploadChatAttachment(fakeClient, "", fakeFile);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toContain("conversation ID");
    }
  });

  it("fails if file exceeds 10 MB", async () => {
    const bigFile = new File(["a"], "big.pdf", { type: "application/pdf" });
    Object.defineProperty(bigFile, "size", {
      value: MAX_ATTACHMENT_SIZE + 1024,
    });
    const fakeClient = {} as unknown as SupabaseClient;

    const result = await uploadChatAttachment(fakeClient, "conv-123", bigFile);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toContain("10 MB limit");
    }
  });

  it("fails if file type is not allowed (e.g. text/html)", async () => {
    const htmlFile = new File(["<html></html>"], "bad.html", {
      type: "text/html",
    });
    const fakeClient = {} as unknown as SupabaseClient;

    const result = await uploadChatAttachment(fakeClient, "conv-123", htmlFile);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toContain("Only JPEG, PNG, WebP images and PDF");
    }
  });

  it("uploads valid file to conversation folder in chat-attachments bucket", async () => {
    const fakeUpload = vi.fn().mockResolvedValue({ error: null });
    const fakeClient = {
      storage: {
        from: vi.fn().mockReturnValue({
          upload: fakeUpload,
        }),
      },
    } as unknown as SupabaseClient;

    const validPhoto = new File(["dummy"], "my photo.jpg", {
      type: "image/jpeg",
    });

    const result = await uploadChatAttachment(
      fakeClient,
      "conv-456",
      validPhoto,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.fileName).toBe("my photo.jpg");
      expect(result.storagePath).toMatch(
        /^conv-456\/[a-z0-9_-]+-my_photo\.jpg$/,
      );
    }

    expect(fakeUpload).toHaveBeenCalledWith(
      expect.stringMatching(/^conv-456\//),
      validPhoto,
      {
        upsert: false,
        contentType: "image/jpeg",
      },
    );
  });
});
