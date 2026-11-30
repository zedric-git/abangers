import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { ConversationItem, MessageItem } from "@/types/messages";

export type LoadConversationsResult =
  | { ok: true; conversations: ConversationItem[] }
  | { ok: false; conversations: [] };

const LISTING_FK = "listings!conversations_listing_id_fkey";
const LANDLORD_FK = "profiles!conversations_landlord_id_fkey";
const RENTER_FK = "profiles!conversations_renter_id_fkey";

/**
 * Loads all conversations and their messages for a given user (#116, #329),
 * ordered by updated_at desc.
 *
 * Scoped to either renter_id or landlord_id depending on the user's role.
 * Generates 10-minute signed URLs for any photo or document attachments.
 */
export async function loadConversations(
  supabase: SupabaseClient<Database>,
  userId: string,
  role: "renter" | "landlord",
): Promise<LoadConversationsResult> {
  const otherPartyFk = role === "renter" ? LANDLORD_FK : RENTER_FK;
  const filterColumn = role === "renter" ? "renter_id" : "landlord_id";

  const { data, error } = await supabase
    .from("conversations")
    .select(
      `
      id,
      listing_id,
      created_at,
      updated_at,
      listing:${LISTING_FK}(id, title, address, city, monthly_rent, cover_image, images),
      otherParty:${otherPartyFk}(id, full_name, contact_number),
      messages(id, sender_id, content, storage_path, file_name, read_at, created_at)
    `,
    )
    .eq(filterColumn, userId)
    .order("updated_at", { ascending: false });

  if (error) {
    console.error(`Failed to load ${role} conversations:`, error);
    return { ok: false, conversations: [] };
  }

  // Collect all storage paths to create short-lived signed URLs in a single batch
  const allStoragePaths: string[] = [];
  for (const row of data || []) {
    for (const m of (row.messages as Array<{ storage_path?: string | null }>) ||
      []) {
      if (m.storage_path) {
        allStoragePaths.push(m.storage_path);
      }
    }
  }

  const signedUrlMap = new Map<string, string>();
  if (allStoragePaths.length > 0) {
    try {
      const { data: signedList } = await supabase.storage
        .from("chat-attachments")
        .createSignedUrls(allStoragePaths, 600); // 10 minutes (600s)

      if (signedList) {
        for (const item of signedList) {
          if (item.signedUrl && item.path) {
            signedUrlMap.set(item.path, item.signedUrl);
          }
        }
      }
    } catch (err) {
      console.error("Failed to generate attachment signed URLs:", err);
    }
  }

  const conversations: ConversationItem[] = (data || []).map((row) => {
    const rawMessages =
      (row.messages as Array<{
        id: string;
        sender_id: string;
        content: string | null;
        storage_path: string | null;
        file_name: string | null;
        read_at: string | null;
        created_at: string;
      }>) || [];

    const sortedMessages: MessageItem[] = rawMessages
      .slice()
      .sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
      )
      .map((m) => ({
        id: m.id,
        senderId: m.sender_id,
        isMe: m.sender_id === userId,
        content: m.content || "",
        storagePath: m.storage_path ?? null,
        fileName: m.file_name ?? null,
        fileUrl: m.storage_path
          ? (signedUrlMap.get(m.storage_path) ?? null)
          : null,
        readAt: m.read_at,
        createdAt: m.created_at,
      }));

    const lastMsg = sortedMessages[sortedMessages.length - 1];
    const unreadCount = sortedMessages.filter(
      (m) => !m.isMe && !m.readAt,
    ).length;

    const listing = row.listing
      ? {
          id: row.listing.id,
          title: row.listing.title,
          address: row.listing.address,
          city: row.listing.city,
          monthlyRent: row.listing.monthly_rent,
          coverPhoto:
            row.listing.cover_image || row.listing.images?.[0] || null,
        }
      : null;

    const otherParty = {
      id: row.otherParty?.id ?? "",
      name:
        row.otherParty?.full_name?.trim() ||
        (role === "renter" ? "Landlord" : "Renter"),
      role: (role === "renter" ? "landlord" : "renter") as
        "landlord" | "renter",
      phoneNumber: row.otherParty?.contact_number ?? null,
      avatarUrl: null,
    };

    let lastMessageText: string | null = null;
    if (lastMsg) {
      if (lastMsg.content && lastMsg.content.trim()) {
        lastMessageText = lastMsg.content;
      } else if (lastMsg.fileName) {
        lastMessageText = `📎 ${lastMsg.fileName}`;
      }
    }

    return {
      id: row.id,
      listingId: row.listing_id,
      listing,
      otherParty,
      unreadCount,
      lastMessage: lastMessageText,
      lastMessageTime: lastMsg ? lastMsg.createdAt : null,
      updatedAt: row.updated_at,
      messages: sortedMessages,
    };
  });

  return { ok: true, conversations };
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
