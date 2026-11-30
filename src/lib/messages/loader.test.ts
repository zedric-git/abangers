import { describe, expect, it, vi } from "vitest";
import { loadConversations } from "./loader";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

const USER_RENTER = "11111111-0000-4000-8000-000000000001";
const USER_LANDLORD = "22222222-0000-4000-8000-000000000002";
const LISTING_ID = "33333333-0000-4000-8000-000000000003";
const CONV_ID = "44444444-0000-4000-8000-000000000004";

describe("loadConversations", () => {
  it("loads and formats conversations for a renter correctly", async () => {
    const mockData = [
      {
        id: CONV_ID,
        listing_id: LISTING_ID,
        created_at: "2026-11-29T10:00:00Z",
        updated_at: "2026-11-29T10:10:00Z",
        listing: {
          id: LISTING_ID,
          title: "Cozy Dorm",
          address: "123 Main St",
          city: "Cebu City",
          monthly_rent: 4500,
          cover_image: "https://example.com/cover.jpg",
          images: [],
        },
        otherParty: {
          id: USER_LANDLORD,
          full_name: "Maria Santos",
          contact_number: "09171234567",
        },
        messages: [
          {
            id: "m-1",
            sender_id: USER_RENTER,
            content: "Hi! Available pa?",
            storage_path: null,
            file_name: null,
            read_at: "2026-11-29T10:05:00Z",
            created_at: "2026-11-29T10:00:00Z",
          },
          {
            id: "m-2",
            sender_id: USER_LANDLORD,
            content: "Yes, available pa po!",
            storage_path: `${CONV_ID}/sample.pdf`,
            file_name: "sample.pdf",
            read_at: null,
            created_at: "2026-11-29T10:10:00Z",
          },
        ],
      },
    ];

    const fakeCreateSignedUrls = vi.fn().mockResolvedValue({
      data: [
        {
          path: `${CONV_ID}/sample.pdf`,
          signedUrl: "https://example.com/signed/sample.pdf",
        },
      ],
      error: null,
    });

    const fakeClient = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: mockData, error: null }),
          }),
        }),
      }),
      storage: {
        from: vi.fn().mockReturnValue({
          createSignedUrls: fakeCreateSignedUrls,
        }),
      },
    } as unknown as SupabaseClient<Database>;

    const result = await loadConversations(fakeClient, USER_RENTER, "renter");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.conversations).toHaveLength(1);
      const conv = result.conversations[0];
      expect(conv.id).toBe(CONV_ID);
      expect(conv.listing?.title).toBe("Cozy Dorm");
      expect(conv.otherParty.name).toBe("Maria Santos");
      expect(conv.otherParty.role).toBe("landlord");
      expect(conv.messages).toHaveLength(2);
      expect(conv.messages[0].isMe).toBe(true);
      expect(conv.messages[1].isMe).toBe(false);
      expect(conv.messages[1].fileUrl).toBe(
        "https://example.com/signed/sample.pdf",
      );
      expect(conv.messages[1].fileName).toBe("sample.pdf");
      expect(conv.lastMessage).toBe("Yes, available pa po!");
      expect(conv.unreadCount).toBe(1);
    }
  });

  it("handles null listing gracefully when a listing was deleted", async () => {
    const mockData = [
      {
        id: CONV_ID,
        listing_id: LISTING_ID,
        created_at: "2026-11-29T10:00:00Z",
        updated_at: "2026-11-29T10:00:00Z",
        listing: null,
        otherParty: {
          id: USER_RENTER,
          full_name: "Juan Dela Cruz",
          contact_number: null,
        },
        messages: [],
      },
    ];

    const fakeClient = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: mockData, error: null }),
          }),
        }),
      }),
      storage: {
        from: vi.fn().mockReturnValue({
          createSignedUrls: vi.fn().mockResolvedValue({ data: [] }),
        }),
      },
    } as unknown as SupabaseClient<Database>;

    const result = await loadConversations(
      fakeClient,
      USER_LANDLORD,
      "landlord",
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.conversations[0].listing).toBeNull();
      expect(result.conversations[0].otherParty.role).toBe("renter");
    }
  });

  it("returns { ok: false, conversations: [] } when query fails", async () => {
    const fakeClient = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({
              data: null,
              error: { message: "Connection lost", code: "500" },
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient<Database>;

    const result = await loadConversations(fakeClient, USER_RENTER, "renter");

    expect(result.ok).toBe(false);
    expect(result.conversations).toEqual([]);
  });
});
