export interface MessageItem {
  id: string;
  senderId: string;
  isMe: boolean;
  content: string;
  storagePath?: string | null;
  fileName?: string | null;
  fileUrl?: string | null; // Short-lived signed URL
  readAt: string | null;
  createdAt: string;
  failed?: boolean;
}

export interface ConversationListing {
  id: string;
  title: string;
  address: string;
  city: string | null;
  monthlyRent: number;
  coverPhoto: string | null;
}

export interface ConversationOtherParty {
  id: string;
  name: string;
  role: "landlord" | "renter";
  phoneNumber: string | null;
  avatarUrl: string | null;
}

export interface ConversationItem {
  id: string;
  listingId: string;
  listing: ConversationListing | null; // null if listing was deleted or archived
  otherParty: ConversationOtherParty;
  unreadCount: number;
  lastMessage: string | null;
  lastMessageTime: string | null;
  updatedAt: string;
  messages: MessageItem[];
}

export interface NewThreadListing {
  id: string;
  title: string;
  address: string;
  city: string | null;
  monthlyRent: number;
  coverPhoto: string | null;
  landlord: {
    id: string;
    name: string;
    phoneNumber: string | null;
    avatarUrl: string | null;
  };
}
