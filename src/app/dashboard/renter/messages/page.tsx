import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import RenterMessagesView from "@/components/RenterMessagesView";
import { getDevServerConversations } from "@/lib/messages/server-dev-store";
import type {
  ConversationItem,
  NewThreadListing,
  MessageItem,
} from "@/types/messages";

export const dynamic = "force-dynamic";

interface RenterMessagesPageProps {
  searchParams: Promise<{ conversation?: string; listing?: string }>;
}

export default async function RenterMessagesPage({
  searchParams,
}: RenterMessagesPageProps) {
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

  if (profile?.role === "landlord") {
    redirect("/dashboard/landlord/messages");
  } else if (profile?.role === "admin") {
    redirect("/dashboard/admin");
  }

  // Load all conversations for this renter
  const { data: convRows, error: convError } = await supabase
    .from("conversations")
    .select(
      `
      id,
      listing_id,
      created_at,
      updated_at,
      listing:listings(id, title, address, city, monthly_rent, cover_image, images),
      landlord:profiles!conversations_landlord_id_fkey(id, full_name, contact_number),
      messages(id, sender_id, content, image_url, file_name, read_at, created_at)
    `,
    )
    .eq("renter_id", user.id)
    .order("updated_at", { ascending: false });

  if (convError && convError.code !== "PGRST205") {
    console.error("Error fetching renter conversations:", convError);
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

    const rawLandlord = row.landlord as unknown as {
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
        id: rawLandlord?.id ?? "",
        name: rawLandlord?.full_name ?? "Landlord",
        role: "landlord",
        phoneNumber: rawLandlord?.contact_number ?? null,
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
      "renter",
    );
    if (devConvs.length > 0) {
      conversations.push(...devConvs);
    }
  }

  const { conversation: conversationId, listing: listingId } =
    await searchParams;

  let activeConversationId: string | undefined = undefined;
  let initialNewThreadListing: NewThreadListing | null = null;
  let notice: string | null = null;

  if (listingId) {
    // Check if the renter already has a conversation for this listing
    const existing = conversations.find((c) => c.listingId === listingId);
    if (existing) {
      activeConversationId = existing.id;
    } else {
      // Query the listing to display in the new thread composer
      const { data: listingData, error: listingError } = await supabase
        .from("listings")
        .select(
          `
          id,
          title,
          address,
          city,
          monthly_rent,
          cover_image,
          images,
          landlord:profiles!listings_landlord_id_fkey(id, full_name, contact_number)
        `,
        )
        .eq("id", listingId)
        .maybeSingle();

      if (listingError || !listingData) {
        notice =
          "The listing you inquired about was not found or is no longer available.";
      } else {
        const landlordProfile = listingData.landlord as unknown as {
          id: string;
          full_name: string | null;
          contact_number: string | null;
        } | null;

        initialNewThreadListing = {
          id: listingData.id,
          title: listingData.title,
          address: listingData.address,
          city: listingData.city,
          monthlyRent: listingData.monthly_rent,
          coverPhoto:
            listingData.cover_image || listingData.images?.[0] || null,
          landlord: {
            id: landlordProfile?.id ?? "",
            name: landlordProfile?.full_name ?? "Landlord",
            phoneNumber: landlordProfile?.contact_number ?? null,
            avatarUrl: null,
          },
        };
      }
    }
  }

  if (conversationId && !activeConversationId) {
    const existing = conversations.find((c) => c.id === conversationId);
    if (existing) {
      activeConversationId = existing.id;
    } else if (convError?.code !== "PGRST205" && conversations.length > 0) {
      notice =
        "The conversation could not be found or you do not have permission to view it.";
    }
  }

  // Fallback: pick the first conversation if no thread is chosen
  if (
    !activeConversationId &&
    !initialNewThreadListing &&
    conversations.length > 0
  ) {
    activeConversationId = conversations[0].id;
  }

  return (
    <RenterMessagesView
      initialConversations={conversations}
      initialActiveConversationId={activeConversationId}
      initialNewThreadListing={initialNewThreadListing}
      notice={notice}
      currentUserId={user.id}
    />
  );
}
