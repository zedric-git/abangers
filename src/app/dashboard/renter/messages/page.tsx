import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import RenterMessagesView from "@/components/RenterMessagesView";
import { loadConversations } from "@/lib/messages/loader";
import {
  lookupListing,
  LISTING_LOAD_ERROR_MESSAGE,
} from "@/lib/listing-lookup";
import type { NewThreadListing } from "@/types/messages";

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

  const convResult = await loadConversations(supabase, user.id, "renter");
  const conversations = convResult.conversations;

  const { conversation: conversationId, listing: listingId } =
    await searchParams;

  let activeConversationId: string | undefined = undefined;
  let initialNewThreadListing: NewThreadListing | null = null;
  let notice: string | null = null;

  if (listingId) {
    const existing = conversations.find((c) => c.listingId === listingId);
    if (existing) {
      activeConversationId = existing.id;
    } else {
      const listingQuery = await supabase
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

      const lookup = lookupListing(listingQuery);
      if (lookup.kind === "missing") {
        notice =
          "The listing you inquired about was not found or is no longer available.";
      } else if (lookup.kind === "failed") {
        notice = LISTING_LOAD_ERROR_MESSAGE;
      } else {
        const listingData = lookup.listing;
        initialNewThreadListing = {
          id: listingData.id,
          title: listingData.title,
          address: listingData.address,
          city: listingData.city,
          monthlyRent: listingData.monthly_rent,
          coverPhoto:
            listingData.cover_image || listingData.images?.[0] || null,
          landlord: {
            id: listingData.landlord?.id ?? "",
            name: listingData.landlord?.full_name?.trim() || "Landlord",
            phoneNumber: listingData.landlord?.contact_number ?? null,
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
    } else if (convResult.ok && conversations.length > 0) {
      notice =
        "The conversation could not be found or you do not have permission to view it.";
    }
  }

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
      loadError={!convResult.ok}
    />
  );
}
