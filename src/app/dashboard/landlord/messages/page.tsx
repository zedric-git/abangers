import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import LandlordMessagesView from "@/components/LandlordMessagesView";
import { getDevServerConversations } from "@/lib/messages/server-dev-store";
import type { ConversationItem, MessageItem } from "@/types/messages";

export const dynamic = "force-dynamic";

interface LandlordMessagesPageProps {
  searchParams: Promise<{ conversation?: string }>;
}

export default async function LandlordMessagesPage({
  searchParams,
}: LandlordMessagesPageProps) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role === "renter") {
    redirect("/dashboard/renter/messages");
  } else if (profile?.role === "admin") {
    redirect("/dashboard/admin");
  }

  // Load all conversations for this landlord
  const { data: convRows, error: convError } = await supabase
    .from("conversations")
    .select(
      `
      id,
      listing_id,
      created_at,
      updated_at,
      listing:listings(id, title, address, city, monthly_rent, cover_image, images),
      renter:profiles!conversations_renter_id_fkey(id, full_name, contact_number),
      messages(id, sender_id, content, image_url, file_name, read_at, created_at)
    `,
    )
    .eq("landlord_id", user.id)
    .order("updated_at", { ascending: false });

  if (convError && convError.code !== "PGRST205") {
    console.error("Error fetching landlord conversations:", convError);
  }

  const conversations: ConversationItem[] = (convRows || []).map((row) => {
    // Sort messages chronologically
    const rawMessages = (row.messages || []) as Array<{
      id: string;
      sender_id: string;
      content: string;
      image_url: string | null;
      file_name: string | null;
      read_at: string | null;
      created_at: string;
    }>;

    rawMessages.sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );

    const messages: MessageItem[] = rawMessages.map((m) => ({
      id: m.id,
      senderId: m.sender_id,
      isMe: m.sender_id === user.id,
      content: m.content,
      imageUrl: m.image_url,
      fileName: m.file_name,
      readAt: m.read_at,
      createdAt: m.created_at,
    }));

    const lastMsg = messages[messages.length - 1];
    const unreadCount = messages.filter(
      (m) => !m.isMe && m.readAt === null,
    ).length;

    const rawListing = row.listing as unknown as {
      id: string;
      title: string;
      address: string;
      city: string | null;
      monthly_rent: number;
      cover_image: string | null;
      images: string[] | null;
    } | null;

    const rawRenter = row.renter as unknown as {
      id: string;
      full_name: string | null;
      contact_number: string | null;
    } | null;

    return {
      id: row.id,
      listingId: row.listing_id,
      listing: rawListing
        ? {
            id: rawListing.id,
            title: rawListing.title,
            address: rawListing.address,
            city: rawListing.city,
            monthlyRent: rawListing.monthly_rent,
            coverPhoto:
              rawListing.cover_image || rawListing.images?.[0] || null,
          }
        : null,
      otherParty: {
        id: rawRenter?.id ?? "",
        name: rawRenter?.full_name ?? "Renter",
        role: "renter",
        phoneNumber: rawRenter?.contact_number ?? null,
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
      lastMessageTime: lastMsg ? lastMsg.createdAt : row.created_at,
      updatedAt: row.updated_at,
      messages,
    };
  });

  if (conversations.length === 0) {
    const devConvs = await getDevServerConversations(
      supabase,
      user.id,
      "landlord",
    );
    if (devConvs.length > 0) {
      conversations.push(...devConvs);
    }
  }

  const { conversation: conversationId } = await searchParams;

  let activeConversationId: string | undefined = undefined;
  let notice: string | null = null;

  if (conversationId) {
    const existing = conversations.find((c) => c.id === conversationId);
    if (existing) {
      activeConversationId = existing.id;
    } else if (convError?.code !== "PGRST205" && conversations.length > 0) {
      notice =
        "The conversation could not be found or you do not have permission to view it.";
    }
  }

  // Fallback: pick the first conversation if no thread is chosen
  if (!activeConversationId && conversations.length > 0) {
    activeConversationId = conversations[0].id;
  }

  return (
    <LandlordMessagesView
      initialConversations={conversations}
      initialActiveConversationId={activeConversationId}
      notice={notice}
      currentUserId={user.id}
    />
  );
}
