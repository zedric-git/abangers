import { describe, expect, it, vi } from "vitest";
import { sendMessage } from "./send-message";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

const USER_ID = "11111111-0000-4000-8000-000000000001";
const LISTING_ID = "22222222-0000-4000-8000-000000000002";
const CONV_ID = "33333333-0000-4000-8000-000000000003";

describe("sendMessage", () => {
  it("fails when user is not signed in", async () => {
    const fakeClient = {} as unknown as SupabaseClient<Database>;
    const result = await sendMessage(fakeClient, null, {
      conversationId: CONV_ID,
      content: "Hello",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("not_signed_in");
    }
  });

  it("fails with invalid_input when message content is empty and no attachment", async () => {
    const fakeClient = {} as unknown as SupabaseClient<Database>;
    const result = await sendMessage(fakeClient, USER_ID, {
      conversationId: CONV_ID,
      content: "   ",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("invalid_input");
    }
  });

  it("sends first message via rpc send_first_message", async () => {
    const fakeRpc = vi.fn().mockResolvedValue({
      data: {
        id: "m-100",
        conversation_id: CONV_ID,
        sender_id: USER_ID,
        content: "First message",
        storage_path: null,
        file_name: null,
        read_at: null,
        created_at: "2026-11-29T12:00:00Z",
      },
      error: null,
    });

    const fakeClient = {
      rpc: fakeRpc,
    } as unknown as SupabaseClient<Database>;

    const result = await sendMessage(fakeClient, USER_ID, {
      listingId: LISTING_ID,
      content: "First message",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.conversationId).toBe(CONV_ID);
      expect(result.data.message.content).toBe("First message");
    }
    expect(fakeRpc).toHaveBeenCalledWith("send_first_message", {
      p_listing_id: LISTING_ID,
      p_content: "First message",
    });
  });

  it("returns listing_not_found when listing does not exist (23503)", async () => {
    const fakeRpc = vi.fn().mockResolvedValue({
      data: null,
      error: { code: "23503", message: "foreign key error" },
    });

    const fakeClient = {
      rpc: fakeRpc,
    } as unknown as SupabaseClient<Database>;

    const result = await sendMessage(fakeClient, USER_ID, {
      listingId: LISTING_ID,
      content: "First message",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("listing_not_found");
    }
  });

  it("sends message in existing conversation via insert with attachment", async () => {
    const fakeSingle = vi.fn().mockResolvedValue({
      data: {
        id: "m-200",
        conversation_id: CONV_ID,
        sender_id: USER_ID,
        content: "Here is the document",
        storage_path: `${CONV_ID}/doc.pdf`,
        file_name: "doc.pdf",
        read_at: null,
        created_at: "2026-11-29T12:05:00Z",
      },
      error: null,
    });

    const fakeClient = {
      from: vi.fn().mockReturnValue({
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            single: fakeSingle,
          }),
        }),
      }),
      storage: {
        from: vi.fn().mockReturnValue({
          createSignedUrl: vi.fn().mockResolvedValue({
            data: { signedUrl: "https://example.com/signed/doc.pdf" },
          }),
        }),
      },
    } as unknown as SupabaseClient<Database>;

    const result = await sendMessage(fakeClient, USER_ID, {
      conversationId: CONV_ID,
      content: "Here is the document",
      storagePath: `${CONV_ID}/doc.pdf`,
      fileName: "doc.pdf",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.message.id).toBe("m-200");
      expect(result.data.message.file_name).toBe("doc.pdf");
      expect(result.data.message.file_url).toBe(
        "https://example.com/signed/doc.pdf",
      );
    }
  });
});
