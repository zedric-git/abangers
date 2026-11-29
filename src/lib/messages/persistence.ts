import type { ConversationItem, MessageItem } from "@/types/messages";

const RENTER_STORAGE_PREFIX = "boardinghub_renter_convs_";
const LANDLORD_STORAGE_PREFIX = "boardinghub_landlord_convs_";
const PINNED_STORAGE_PREFIX = "boardinghub_pinned_";
const DELETED_STORAGE_PREFIX = "boardinghub_deleted_";

export function getStorageKey(
  role: "renter" | "landlord",
  userId: string,
): string {
  return role === "renter"
    ? `${RENTER_STORAGE_PREFIX}${userId}`
    : `${LANDLORD_STORAGE_PREFIX}${userId}`;
}

export function loadStoredConversations(
  role: "renter" | "landlord",
  userId: string,
): ConversationItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(getStorageKey(role, userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((c: ConversationItem) => ({
      ...c,
      messages: deduplicateMessages(c.messages || []),
    }));
  } catch {
    return [];
  }
}

export function saveStoredConversations(
  role: "renter" | "landlord",
  userId: string,
  conversations: ConversationItem[],
): void {
  if (typeof window === "undefined") return;
  try {
    const deduplicated = mergeConversations([], conversations);
    localStorage.setItem(
      getStorageKey(role, userId),
      JSON.stringify(deduplicated),
    );
  } catch (err) {
    console.warn("Failed to save conversations to localStorage:", err);
  }
}

export function loadStoredPinnedIds(userId: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(`${PINNED_STORAGE_PREFIX}${userId}`);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function saveStoredPinnedIds(userId: string, ids: string[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      `${PINNED_STORAGE_PREFIX}${userId}`,
      JSON.stringify(ids),
    );
  } catch {}
}

export function loadStoredDeletedIds(userId: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(`${DELETED_STORAGE_PREFIX}${userId}`);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function saveStoredDeletedIds(userId: string, ids: string[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      `${DELETED_STORAGE_PREFIX}${userId}`,
      JSON.stringify(ids),
    );
  } catch {}
}

/**
 * Deduplicates messages within a thread.
 * Removes duplicate messages that have:
 * 1) Identical ID, OR
 * 2) Same senderId, same content, same attachment, sent within 10 seconds of each other
 * (which occurs when an optimistic temporary message is confirmed or retried).
 */
export function deduplicateMessages(messages: MessageItem[]): MessageItem[] {
  const result: MessageItem[] = [];

  for (const msg of messages) {
    const existingIndex = result.findIndex((existing) => {
      if (existing.id === msg.id) return true;
      if (
        existing.senderId === msg.senderId &&
        existing.content === msg.content &&
        (existing.fileName || null) === (msg.fileName || null) &&
        (existing.imageUrl || null) === (msg.imageUrl || null)
      ) {
        const timeDiff = Math.abs(
          new Date(existing.createdAt).getTime() -
            new Date(msg.createdAt).getTime(),
        );
        return timeDiff < 10000;
      }
      return false;
    });

    if (existingIndex === -1) {
      result.push(msg);
    } else {
      const existing = result[existingIndex];
      const isExistingTemp = existing.id.startsWith("temp-") || existing.failed;
      const isMsgTemp = msg.id.startsWith("temp-") || msg.failed;
      if (isExistingTemp && !isMsgTemp) {
        result[existingIndex] = msg;
      }
    }
  }

  return result.sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
}

export function mergeConversations(
  serverConvs: ConversationItem[],
  localConvs: ConversationItem[],
): ConversationItem[] {
  const map = new Map<string, ConversationItem>();

  const getKey = (c: ConversationItem) =>
    c.listingId ? `listing_${c.listingId}` : `conv_${c.id}`;

  const all = [...localConvs, ...serverConvs];

  for (const c of all) {
    const key = getKey(c);
    if (!map.has(key)) {
      map.set(key, c);
    } else {
      const existing = map.get(key)!;
      // Combine messages without duplicates
      const allMsgs = [...existing.messages, ...c.messages];
      const sortedMsgs = deduplicateMessages(allMsgs);

      // Prefer non-temporary ID or most recent updatedAt
      const preferredId = c.id.startsWith("temp-") ? existing.id : c.id;

      map.set(key, {
        ...existing,
        ...c,
        id: preferredId,
        messages: sortedMsgs,
        unreadCount: Math.max(existing.unreadCount, c.unreadCount),
        lastMessage:
          sortedMsgs.length > 0
            ? sortedMsgs[sortedMsgs.length - 1].content ||
              (sortedMsgs[sortedMsgs.length - 1].imageUrl
                ? sortedMsgs[sortedMsgs.length - 1].fileName
                  ? `📎 ${sortedMsgs[sortedMsgs.length - 1].fileName}`
                  : "📷 Photo"
                : "")
            : existing.lastMessage || c.lastMessage,
        lastMessageTime:
          sortedMsgs.length > 0
            ? sortedMsgs[sortedMsgs.length - 1].createdAt
            : existing.lastMessageTime || c.lastMessageTime,
        updatedAt:
          new Date(c.updatedAt).getTime() >
          new Date(existing.updatedAt).getTime()
            ? c.updatedAt
            : existing.updatedAt,
      });
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

export function syncConversationToRecipient(
  senderRole: "renter" | "landlord",
  senderUserId: string,
  conv: ConversationItem,
): void {
  if (typeof window === "undefined") return;
  try {
    const recipientRole = senderRole === "renter" ? "landlord" : "renter";
    const recipientUserId = conv.otherParty.id;
    if (!recipientUserId) return;

    const existingRecipConvs = loadStoredConversations(
      recipientRole,
      recipientUserId,
    ).filter((c) =>
      conv.listingId
        ? c.listingId !== conv.listingId && c.id !== conv.id
        : c.id !== conv.id,
    );

    // Map messages so isMe is appropriately inverted for the recipient
    const recipientMsgs: MessageItem[] = conv.messages.map((m) => ({
      ...m,
      isMe: m.senderId === recipientUserId,
    }));

    const lastMsg = recipientMsgs[recipientMsgs.length - 1];
    const recipientConv: ConversationItem = {
      ...conv,
      otherParty: {
        id: senderUserId,
        name: senderRole === "renter" ? "Renter" : conv.otherParty.name,
        role: senderRole,
        phoneNumber: null,
        avatarUrl: null,
      },
      unreadCount: lastMsg && !lastMsg.isMe && lastMsg.readAt === null ? 1 : 0,
      lastMessage: conv.lastMessage,
      lastMessageTime: conv.lastMessageTime,
      updatedAt: conv.updatedAt,
      messages: recipientMsgs,
    };

    const updatedRecipConvs = [
      recipientConv,
      ...existingRecipConvs.filter((c) => c.id !== conv.id),
    ];

    saveStoredConversations(recipientRole, recipientUserId, updatedRecipConvs);

    // Notify other open tabs/windows
    if (typeof CustomEvent !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("boardinghub_messages_synced", {
          detail: { senderUserId, recipientUserId },
        }),
      );
    } else {
      window.dispatchEvent(new Event("boardinghub_messages_synced"));
    }
  } catch (err) {
    console.warn("Failed to sync conversation to recipient:", err);
  }
}
