import fs from "fs";
import path from "path";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ConversationItem, MessageItem } from "@/types/messages";
import type { MessageRecord } from "./actions";

export interface DevServerConversation {
  id: string;
  listingId: string;
  renterId: string;
  landlordId: string;
  createdAt: string;
  updatedAt: string;
  messages: Array<{
    id: string;
    senderId: string;
    content: string;
    imageUrl: string | null;
    fileName: string | null;
    readAt: string | null;
    createdAt: string;
  }>;
}

const STORE_PATH = path.join(process.cwd(), ".next", "dev-messages-store.json");

const DEFAULT_SEED_STORE: DevServerConversation[] = [
  {
    id: "e1b2c3d4-0000-4000-8000-000000000001",
    listingId: "a1b2c3d4-0000-4000-8000-000000000002",
    renterId: "04dd5d6a-471a-4fb1-b428-0d97c7024b64", // Ana Reyes
    landlordId: "6850f44c-7986-4597-b07a-328d2b935cf0", // Maria Santos
    createdAt: new Date(Date.now() - 7200000).toISOString(),
    updatedAt: new Date(Date.now() - 600000).toISOString(),
    messages: [
      {
        id: "f1b2c3d4-0000-4000-8000-000000000001",
        senderId: "04dd5d6a-471a-4fb1-b428-0d97c7024b64",
        content: "Hi po! Is the study area open 24/7?",
        imageUrl: null,
        fileName: null,
        readAt: new Date(Date.now() - 3600000).toISOString(),
        createdAt: new Date(Date.now() - 7200000).toISOString(),
      },
      {
        id: "f1b2c3d4-0000-4000-8000-000000000002",
        senderId: "6850f44c-7986-4597-b07a-328d2b935cf0",
        content:
          "Hello! Yes, the study area is open 24/7 with high-speed Wi-Fi.",
        imageUrl: null,
        fileName: null,
        readAt: null,
        createdAt: new Date(Date.now() - 600000).toISOString(),
      },
    ],
  },
];

function readStore(): DevServerConversation[] {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return [...DEFAULT_SEED_STORE];
}

function writeStore(data: DevServerConversation[]): void {
  try {
    const dir = path.dirname(STORE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), "utf8");
  } catch (err) {
    console.warn("Failed to write dev messages store:", err);
  }
}

/**
 * Saves a message to the server dev store (used when remote database table conversations
 * does not exist yet before PR 0021 merge).
 */
export async function addDevServerMessage(
  supabase: SupabaseClient,
  senderId: string,
  params: {
    conversationId?: string;
    listingId?: string;
    content?: string;
    imageUrl?: string | null;
    fileName?: string | null;
  },
): Promise<{ message: MessageRecord; conversationId: string }> {
  const store = readStore();
  const now = new Date().toISOString();
  const messageId = crypto.randomUUID();

  let conv: DevServerConversation | undefined;

  if (params.conversationId) {
    conv = store.find((c) => c.id === params.conversationId);
  }

  if (!conv && params.listingId) {
    // Check if conversation already exists for this listing and renter
    conv = store.find(
      (c) => c.listingId === params.listingId && c.renterId === senderId,
    );

    if (!conv) {
      // Look up landlord from listing
      const { data: listingData } = await supabase
        .from("listings")
        .select("id, landlord_id")
        .eq("id", params.listingId)
        .maybeSingle();

      const landlordId =
        listingData?.landlord_id || "6850f44c-7986-4597-b07a-328d2b935cf0"; // fallback Maria Santos
      const newConvId = crypto.randomUUID();

      conv = {
        id: newConvId,
        listingId: params.listingId,
        renterId: senderId,
        landlordId,
        createdAt: now,
        updatedAt: now,
        messages: [],
      };
      store.unshift(conv);
    }
  }

  if (!conv) {
    const fallbackConvId = params.conversationId || crypto.randomUUID();
    conv = {
      id: fallbackConvId,
      listingId: params.listingId || "",
      renterId: senderId,
      landlordId: "6850f44c-7986-4597-b07a-328d2b935cf0",
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
    store.unshift(conv);
  }

  const newMsg = {
    id: messageId,
    senderId,
    content: params.content || "",
    imageUrl: params.imageUrl || null,
    fileName: params.fileName || null,
    readAt: null,
    createdAt: now,
  };

  conv.messages.push(newMsg);
  conv.updatedAt = now;

  writeStore(store);

  return {
    message: {
      id: messageId,
      conversation_id: conv.id,
      sender_id: senderId,
      content: params.content || "",
      image_url: params.imageUrl || null,
      file_name: params.fileName || null,
      read_at: null,
      created_at: now,
    },
    conversationId: conv.id,
  };
}

/**
 * Loads conversations for a user from the dev store when Supabase tables return PGRST205.
 */
export async function getDevServerConversations(
  supabase: SupabaseClient,
  userId: string,
  role: "renter" | "landlord",
): Promise<ConversationItem[]> {
  const store = readStore();
  const matched = store.filter((c) =>
    role === "renter" ? c.renterId === userId : c.landlordId === userId,
  );

  if (matched.length === 0) return [];

  const results: ConversationItem[] = [];

  for (const row of matched) {
    // Fetch listing info
    let listingInfo: ConversationItem["listing"] = null;
    if (row.listingId) {
      const { data: listingData } = await supabase
        .from("listings")
        .select("id, title, address, city, monthly_rent, cover_image, images")
        .eq("id", row.listingId)
        .maybeSingle();

      if (listingData) {
        listingInfo = {
          id: listingData.id,
          title: listingData.title,
          address: listingData.address,
          city: listingData.city,
          monthlyRent: listingData.monthly_rent,
          coverPhoto:
            listingData.cover_image || listingData.images?.[0] || null,
        };
      }
    }

    // Fetch other party profile
    const otherUserId = role === "renter" ? row.landlordId : row.renterId;
    const { data: otherProfile } = await supabase
      .from("profiles")
      .select("id, full_name, contact_number")
      .eq("id", otherUserId)
      .maybeSingle();

    const otherPartyName =
      otherProfile?.full_name ||
      (role === "renter" ? "Maria Santos" : "Ana Reyes");

    const messages: MessageItem[] = row.messages.map((m) => ({
      id: m.id,
      senderId: m.senderId,
      isMe: m.senderId === userId,
      content: m.content,
      imageUrl: m.imageUrl,
      fileName: m.fileName,
      readAt: m.readAt,
      createdAt: m.createdAt,
    }));

    const lastMsg = messages[messages.length - 1];
    const unreadCount = messages.filter(
      (m) => !m.isMe && m.readAt === null,
    ).length;

    results.push({
      id: row.id,
      listingId: row.listingId,
      listing: listingInfo,
      otherParty: {
        id: otherUserId,
        name: otherPartyName,
        role: role === "renter" ? "landlord" : "renter",
        phoneNumber: otherProfile?.contact_number || null,
        avatarUrl: null,
      },
      unreadCount,
      lastMessage: lastMsg
        ? lastMsg.content ||
          (lastMsg.imageUrl
            ? lastMsg.fileName
              ? `📎 ${lastMsg.fileName}`
              : "📷 Photo"
            : "")
        : null,
      lastMessageTime: lastMsg ? lastMsg.createdAt : row.createdAt,
      updatedAt: row.updatedAt,
      messages,
    });
  }

  return results.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}
