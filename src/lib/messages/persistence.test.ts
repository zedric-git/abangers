import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  mergeConversations,
  loadStoredConversations,
  saveStoredConversations,
  syncConversationToRecipient,
  deduplicateMessages,
} from "./persistence";
import type { ConversationItem, MessageItem } from "@/types/messages";

describe("messages persistence", () => {
  const dummyListing = {
    id: "list-1",
    title: "Cozy Dorm",
    address: "123 Main St",
    city: "Cebu",
    monthlyRent: 3500,
    coverPhoto: null,
  };

  const dummyMsg1: MessageItem = {
    id: "msg-1",
    senderId: "user-renter",
    isMe: true,
    content: "Hi!",
    readAt: null,
    createdAt: "2026-11-29T10:00:00Z",
  };

  const dummyMsg2: MessageItem = {
    id: "msg-2",
    senderId: "user-renter",
    isMe: true,
    content: "Is this still available?",
    readAt: null,
    createdAt: "2026-11-29T10:05:00Z",
  };

  const conv1: ConversationItem = {
    id: "conv-1",
    listingId: "list-1",
    listing: dummyListing,
    otherParty: {
      id: "user-landlord",
      name: "Landlord 1",
      role: "landlord",
      phoneNumber: null,
      avatarUrl: null,
    },
    unreadCount: 0,
    lastMessage: "Hi!",
    lastMessageTime: "2026-11-29T10:00:00Z",
    updatedAt: "2026-11-29T10:00:00Z",
    messages: [dummyMsg1],
  };

  const storageMock = (() => {
    let store: Record<string, string> = {};
    return {
      getItem: (key: string) => store[key] || null,
      setItem: (key: string, value: string) => {
        store[key] = value.toString();
      },
      clear: () => {
        store = {};
      },
      removeItem: (key: string) => {
        delete store[key];
      },
    };
  })();

  beforeEach(() => {
    vi.stubGlobal("window", {
      dispatchEvent: vi.fn(),
    });
    vi.stubGlobal("localStorage", storageMock);
    storageMock.clear();
  });

  it("merges local and server conversations cleanly without duplicates", () => {
    const serverConvs: ConversationItem[] = [
      {
        ...conv1,
        messages: [dummyMsg1, dummyMsg2],
        lastMessage: "Is this still available?",
        updatedAt: "2026-11-29T10:05:00Z",
      },
    ];

    const localConvs: ConversationItem[] = [conv1];

    const merged = mergeConversations(serverConvs, localConvs);
    expect(merged.length).toBe(1);
    expect(merged[0].messages.length).toBe(2);
    expect(merged[0].lastMessage).toBe("Is this still available?");
  });

  it("deduplicates conversations that share the same listingId", () => {
    const convA: ConversationItem = {
      ...conv1,
      id: "temp-conv-123",
      messages: [dummyMsg1],
    };
    const convB: ConversationItem = {
      ...conv1,
      id: "real-conv-456",
      messages: [dummyMsg2],
    };

    const merged = mergeConversations([], [convA, convB]);
    expect(merged.length).toBe(1);
    expect(merged[0].id).toBe("real-conv-456");
    expect(merged[0].messages.length).toBe(2);
  });

  it("saves and loads conversations from localStorage", () => {
    saveStoredConversations("renter", "user-renter", [conv1]);
    const loaded = loadStoredConversations("renter", "user-renter");
    expect(loaded.length).toBe(1);
    expect(loaded[0].id).toBe("conv-1");
  });

  it("syncs sent conversation to recipient store", () => {
    syncConversationToRecipient("renter", "user-renter", {
      ...conv1,
      messages: [dummyMsg1],
    });

    const landlordLoaded = loadStoredConversations("landlord", "user-landlord");
    expect(landlordLoaded.length).toBe(1);
    expect(landlordLoaded[0].messages[0].isMe).toBe(false);
    expect(landlordLoaded[0].otherParty.id).toBe("user-renter");
  });

  it("deduplicates identical messages sent within 10 seconds", () => {
    const optimisticMsg: MessageItem = {
      id: "temp-msg-1",
      senderId: "user-renter",
      isMe: true,
      content: "Hello!",
      readAt: null,
      createdAt: "2026-11-29T10:00:00.000Z",
    };

    const serverMsg: MessageItem = {
      id: "real-msg-1",
      senderId: "user-renter",
      isMe: true,
      content: "Hello!",
      readAt: null,
      createdAt: "2026-11-29T10:00:00.500Z",
    };

    const deduplicated = deduplicateMessages([optimisticMsg, serverMsg]);
    expect(deduplicated.length).toBe(1);
    expect(deduplicated[0].id).toBe("real-msg-1");
  });
});
