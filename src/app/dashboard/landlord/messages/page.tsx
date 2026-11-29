import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import LandlordMessagesView from "@/components/LandlordMessagesView";
import { loadConversations } from "@/lib/messages/loader";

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

  const convResult = await loadConversations(supabase, user.id, "landlord");
  const conversations = convResult.conversations;

  const { conversation: conversationId } = await searchParams;

  let activeConversationId: string | undefined = undefined;
  let notice: string | null = null;

  if (conversationId) {
    const existing = conversations.find((c) => c.id === conversationId);
    if (existing) {
      activeConversationId = existing.id;
    } else if (convResult.ok && conversations.length > 0) {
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
      loadError={!convResult.ok}
    />
  );
}
