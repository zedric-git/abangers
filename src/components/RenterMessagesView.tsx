"use client";

import { useState, useRef, useEffect } from "react";
import {
  Search,
  Send,
  ShieldCheck,
  Info,
  Pin,
  CheckCheck,
  X,
  AlertCircle,
  RotateCcw,
  Building,
  AlertTriangle,
  Trash2,
  Image as ImageIcon,
  Paperclip,
  FileText,
  FileSpreadsheet,
  Presentation,
  File,
  Download,
} from "lucide-react";
import type {
  ConversationItem,
  NewThreadListing,
  MessageItem,
} from "@/types/messages";
import {
  sendMessageAction,
  markMessagesAsReadAction,
} from "@/lib/messages/actions";
import {
  loadStoredConversations,
  saveStoredConversations,
  loadStoredPinnedIds,
  saveStoredPinnedIds,
  loadStoredDeletedIds,
  saveStoredDeletedIds,
  mergeConversations,
  syncConversationToRecipient,
  deduplicateMessages,
} from "@/lib/messages/persistence";
import { createClient } from "@/lib/supabase/client";

interface RenterMessagesViewProps {
  initialConversations: ConversationItem[];
  initialActiveConversationId?: string;
  initialNewThreadListing?: NewThreadListing | null;
  notice?: string | null;
  currentUserId: string;
}

function formatMessageTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function formatRelativeTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
    if (diffSec < 60) return "Just now";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
    return date.toLocaleDateString([], { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

function getAvatarInitials(name: string): string {
  return (
    name
      .split(" ")
      .map((w) => w[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "L"
  );
}

function isImageAttachment(url: string, fileName?: string | null): boolean {
  if (fileName) {
    return /\.(jpe?g|jpe|jfif|jif|png|webp|gif|svg|bmp|ico|tiff?|heic|heif|avif)$/i.test(
      fileName,
    );
  }
  if (url.startsWith("data:image/")) return true;
  return /\.(jpe?g|jpe|jfif|jif|png|webp|gif|svg|bmp|ico|tiff?|heic|heif|avif)(\?.*)?$/i.test(
    url,
  );
}

function getFileIcon(fileName?: string | null) {
  const ext = (fileName || "").split(".").pop()?.toLowerCase();
  switch (ext) {
    case "pdf":
      return {
        icon: FileText,
        color:
          "text-rose-500 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800",
      };
    case "doc":
    case "docx":
      return {
        icon: FileText,
        color:
          "text-blue-500 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800",
      };
    case "xls":
    case "xlsx":
    case "csv":
      return {
        icon: FileSpreadsheet,
        color:
          "text-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800",
      };
    case "ppt":
    case "pptx":
      return {
        icon: Presentation,
        color:
          "text-amber-500 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800",
      };
    default:
      return {
        icon: File,
        color:
          "text-purple-500 bg-purple-50 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800",
      };
  }
}

export default function RenterMessagesView({
  initialConversations,
  initialActiveConversationId,
  initialNewThreadListing = null,
  notice: initialNotice = null,
  currentUserId,
}: RenterMessagesViewProps) {
  const [conversations, setConversations] =
    useState<ConversationItem[]>(initialConversations);
  const [activeConvId, setActiveConvId] = useState<string | null>(
    initialActiveConversationId || null,
  );
  const [newThreadListing, setNewThreadListing] =
    useState<NewThreadListing | null>(initialNewThreadListing);
  const [notice, setNotice] = useState<string | null>(initialNotice);

  const [searchQuery, setSearchQuery] = useState("");
  const [inputText, setInputText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  // Pinned & deleted conversation IDs (client-side state)
  const [pinnedConvIds, setPinnedConvIds] = useState<string[]>([]);
  const [deletedConvIds, setDeletedConvIds] = useState<string[]>([]);

  // Safely hydrate stored conversations on client without SSR mismatch
  useEffect(() => {
    const timer = setTimeout(() => {
      const local = loadStoredConversations("renter", currentUserId);
      const pinned = loadStoredPinnedIds(currentUserId);
      const deleted = loadStoredDeletedIds(currentUserId);

      setPinnedConvIds(pinned);
      setDeletedConvIds(deleted);

      const merged = mergeConversations(initialConversations, local);
      setConversations(merged);

      if (initialNewThreadListing) {
        const existing = merged.find(
          (c) => c.listingId === initialNewThreadListing.id,
        );
        if (existing) {
          setActiveConvId(existing.id);
          setNewThreadListing(null);
        } else {
          setActiveConvId(null);
          setNewThreadListing(initialNewThreadListing);
        }
      } else if (initialActiveConversationId) {
        setActiveConvId(initialActiveConversationId);
      } else if (merged.length > 0) {
        setActiveConvId((curr) => curr || merged[0].id);
      }
    }, 0);

    return () => clearTimeout(timer);
  }, [
    currentUserId,
    initialConversations,
    initialNewThreadListing,
    initialActiveConversationId,
  ]);

  // Synchronize across tabs or when other party replies in local dev
  useEffect(() => {
    const handleSync = (e?: Event) => {
      if (
        e instanceof CustomEvent &&
        e.detail?.senderUserId === currentUserId
      ) {
        return;
      }
      const localConvs = loadStoredConversations("renter", currentUserId);
      setConversations((prev) => mergeConversations(prev, localConvs));
    };

    window.addEventListener("storage", handleSync as EventListener);
    window.addEventListener(
      "boardinghub_messages_synced",
      handleSync as EventListener,
    );
    return () => {
      window.removeEventListener("storage", handleSync as EventListener);
      window.removeEventListener(
        "boardinghub_messages_synced",
        handleSync as EventListener,
      );
    };
  }, [currentUserId]);

  // Supabase Realtime subscription for incoming messages when merged to dev
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`renter-realtime-${currentUserId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
        },
        (payload) => {
          const newRow = payload.new as {
            id: string;
            conversation_id: string;
            sender_id: string;
            content: string;
            image_url: string | null;
            file_name: string | null;
            read_at: string | null;
            created_at: string;
          };

          const newMsg: MessageItem = {
            id: newRow.id,
            senderId: newRow.sender_id,
            isMe: newRow.sender_id === currentUserId,
            content: newRow.content,
            imageUrl: newRow.image_url,
            fileName: newRow.file_name,
            readAt: newRow.read_at,
            createdAt: newRow.created_at,
          };

          setConversations((prev) => {
            const next = prev.map((c) => {
              if (c.id === newRow.conversation_id) {
                const updatedMessages = deduplicateMessages([
                  ...c.messages,
                  newMsg,
                ]);
                return {
                  ...c,
                  lastMessage:
                    newMsg.content ||
                    (newMsg.imageUrl
                      ? newMsg.fileName
                        ? `📎 ${newMsg.fileName}`
                        : "📷 Photo"
                      : ""),
                  lastMessageTime: newMsg.createdAt,
                  updatedAt: newMsg.createdAt,
                  unreadCount:
                    newMsg.isMe || activeConvId === c.id
                      ? c.unreadCount
                      : c.unreadCount + 1,
                  messages: updatedMessages,
                };
              }
              return c;
            });
            saveStoredConversations("renter", currentUserId, next);
            return next;
          });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId, activeConvId]);

  // Active conversation state
  const isNewThread = Boolean(!activeConvId && newThreadListing);
  const activeConv = conversations.find((c) => c.id === activeConvId);

  // Notice is only shown if not dismissed AND if we don't have a matching active conversation
  const displayNotice =
    activeConv && notice?.includes("not be found") ? null : notice;

  // Persist conversations whenever they update
  useEffect(() => {
    if (conversations.length > 0) {
      saveStoredConversations("renter", currentUserId, conversations);
    }
  }, [conversations, currentUserId]);

  // Right-click context menu
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    convId: string;
  } | null>(null);

  // Delete confirmation modal
  const [deleteModalConv, setDeleteModalConv] =
    useState<ConversationItem | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Close context menu on any outside click
  useEffect(() => {
    const handleClose = () => setContextMenu(null);
    window.addEventListener("click", handleClose);
    return () => window.removeEventListener("click", handleClose);
  }, []);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversations, activeConvId, newThreadListing]);

  const totalUnread = conversations.reduce((acc, c) => acc + c.unreadCount, 0);

  // Context menu handlers
  const handleContextMenu = (e: React.MouseEvent, convId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      x: Math.min(e.clientX, window.innerWidth - 180),
      y: Math.min(e.clientY, window.innerHeight - 120),
      convId,
    });
  };

  const handleTogglePin = (convId: string) => {
    setPinnedConvIds((prev) => {
      const next = prev.includes(convId)
        ? prev.filter((id) => id !== convId)
        : [...prev, convId];
      saveStoredPinnedIds(currentUserId, next);
      return next;
    });
    setContextMenu(null);
  };

  const handleConfirmDelete = () => {
    if (!deleteModalConv) return;
    const convId = deleteModalConv.id;
    setDeletedConvIds((prev) => {
      const next = [...prev, convId];
      saveStoredDeletedIds(currentUserId, next);
      return next;
    });
    if (activeConvId === convId) {
      setActiveConvId(null);
    }
    setDeleteModalConv(null);
  };

  // Handle conversation selection
  const handleSelectConv = (id: string) => {
    setNewThreadListing(null);
    setActiveConvId(id);
    window.history.replaceState(
      null,
      "",
      `/dashboard/renter/messages?conversation=${id}`,
    );

    const targetConv = conversations.find((c) => c.id === id);
    if (targetConv && targetConv.unreadCount > 0) {
      setConversations((prev) => {
        const next = prev.map((c) =>
          c.id === id ? { ...c, unreadCount: 0 } : c,
        );
        saveStoredConversations("renter", currentUserId, next);
        return next;
      });
      markMessagesAsReadAction(id).catch(console.error);
    }
  };

  // Attachment selection handlers (photos + documents)
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validExtensions = [
      "jpg",
      "jpeg",
      "jpe",
      "jfif",
      "jif",
      "png",
      "webp",
      "gif",
      "svg",
      "bmp",
      "ico",
      "tiff",
      "tif",
      "heic",
      "heif",
      "avif",
      "pdf",
      "doc",
      "docx",
      "xls",
      "xlsx",
      "ppt",
      "pptx",
      "txt",
      "csv",
      "rtf",
      "odt",
      "ods",
      "odp",
    ];
    const ext = file.name.split(".").pop()?.toLowerCase();
    const isImage =
      file.type.startsWith("image/") ||
      (ext
        ? [
            "jpg",
            "jpeg",
            "jpe",
            "jfif",
            "jif",
            "png",
            "webp",
            "gif",
            "svg",
            "bmp",
            "ico",
            "tiff",
            "tif",
            "heic",
            "heif",
            "avif",
          ].includes(ext)
        : false);

    if (!isImage && (!ext || !validExtensions.includes(ext))) {
      setNotice(
        "Supported formats: Photos (JPG, JPEG, PNG, WebP, GIF, etc.), PDF, Word (.doc, .docx), Excel (.xls, .xlsx), PowerPoint (.ppt, .pptx), and text files.",
      );
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setNotice("File must be 20 MB or smaller.");
      return;
    }

    setSelectedFile(file);
    if (isImage) {
      const objectUrl = URL.createObjectURL(file);
      setPreviewUrl(objectUrl);
    } else {
      setPreviewUrl(null);
    }
    setNotice(null);
  };

  const handleRemoveAttachment = () => {
    setSelectedFile(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    if (imageInputRef.current) imageInputRef.current.value = "";
    if (documentInputRef.current) documentInputRef.current.value = "";
  };

  // Send message handler with optimistic update, attachment upload, and retry
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if ((!trimmed && !selectedFile) || isSending || isUploadingPhoto) return;

    const fileToUpload = selectedFile;
    const localPreview = previewUrl;

    setInputText("");
    setSelectedFile(null);
    setPreviewUrl(null);
    if (imageInputRef.current) imageInputRef.current.value = "";
    if (documentInputRef.current) documentInputRef.current.value = "";

    setIsSending(true);

    let finalImageUrl: string | null = null;
    if (fileToUpload) {
      setIsUploadingPhoto(true);
      try {
        const supabase = createClient();
        const cleanName = fileToUpload.name.replace(/[^a-zA-Z0-9.-]/g, "_");
        const filePath = `${currentUserId}/${Date.now()}-${cleanName}`;

        const { data: uploadData, error: uploadErr } = await supabase.storage
          .from("chat-photos")
          .upload(filePath, fileToUpload, {
            cacheControl: "3600",
            upsert: false,
          });

        if (!uploadErr && uploadData) {
          const { data: publicUrlData } = supabase.storage
            .from("chat-photos")
            .getPublicUrl(filePath);
          finalImageUrl = publicUrlData?.publicUrl || null;
        } else {
          finalImageUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(fileToUpload);
          });
        }
      } catch (err) {
        console.warn("Storage upload failed, falling back to data URL:", err);
        finalImageUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(fileToUpload);
        });
      } finally {
        setIsUploadingPhoto(false);
      }
    }

    const tempId = `temp-${crypto.randomUUID()}`;
    const optimisticMessage: MessageItem = {
      id: tempId,
      senderId: currentUserId,
      isMe: true,
      content: trimmed,
      imageUrl: finalImageUrl || localPreview,
      fileName: fileToUpload ? fileToUpload.name : null,
      readAt: null,
      createdAt: new Date().toISOString(),
      failed: false,
    };

    const displaySnippet =
      trimmed ||
      (optimisticMessage.imageUrl
        ? optimisticMessage.fileName
          ? `📎 ${optimisticMessage.fileName}`
          : "📷 Photo"
        : "");

    if (isNewThread && newThreadListing) {
      // Optimistically create temporary conversation in view
      const tempConvId = crypto.randomUUID();
      const optimisticConv: ConversationItem = {
        id: tempConvId,
        listingId: newThreadListing.id,
        listing: {
          id: newThreadListing.id,
          title: newThreadListing.title,
          address: newThreadListing.address,
          city: newThreadListing.city,
          monthlyRent: newThreadListing.monthlyRent,
          coverPhoto: newThreadListing.coverPhoto,
        },
        otherParty: {
          id: newThreadListing.landlord.id,
          name: newThreadListing.landlord.name,
          role: "landlord",
          phoneNumber: newThreadListing.landlord.phoneNumber,
          avatarUrl: newThreadListing.landlord.avatarUrl,
        },
        unreadCount: 0,
        lastMessage: displaySnippet,
        lastMessageTime: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        messages: [optimisticMessage],
      };

      setConversations((prev) => [optimisticConv, ...prev]);
      setActiveConvId(tempConvId);
      setNewThreadListing(null);

      const result = await sendMessageAction({
        listingId: newThreadListing.id,
        content: trimmed,
        imageUrl: finalImageUrl,
        fileName: fileToUpload ? fileToUpload.name : null,
      });

      setIsSending(false);

      if (result.success) {
        const realConvId = result.data.conversationId;
        const realMsg = result.data.message;

        const updatedConv: ConversationItem = {
          ...optimisticConv,
          id: realConvId,
          messages: [
            {
              id: realMsg.id,
              senderId: realMsg.sender_id,
              isMe: true,
              content: realMsg.content,
              imageUrl: realMsg.image_url,
              fileName: realMsg.file_name,
              readAt: realMsg.read_at,
              createdAt: realMsg.created_at,
            },
          ],
        };

        setConversations((prev) => {
          const filtered = prev.filter(
            (c) =>
              c.id !== tempConvId &&
              c.id !== realConvId &&
              (!c.listingId || c.listingId !== optimisticConv.listingId),
          );
          const next = [updatedConv, ...filtered];
          saveStoredConversations("renter", currentUserId, next);
          return next;
        });
        setActiveConvId(realConvId);
        setNewThreadListing(null);
        window.history.replaceState(
          null,
          "",
          `/dashboard/renter/messages?conversation=${realConvId}`,
        );
        syncConversationToRecipient("renter", currentUserId, updatedConv);
      } else {
        // Mark optimistic message failed
        setConversations((prev) =>
          prev.map((c) =>
            c.id === tempConvId
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === tempId ? { ...m, failed: true } : m,
                  ),
                }
              : c,
          ),
        );
      }
      return;
    }

    if (activeConv) {
      // Append optimistic message
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConv.id
            ? {
                ...c,
                lastMessage: displaySnippet,
                lastMessageTime: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                messages: [...c.messages, optimisticMessage],
              }
            : c,
        ),
      );

      const result = await sendMessageAction({
        conversationId: activeConv.id,
        content: trimmed,
        imageUrl: finalImageUrl,
        fileName: fileToUpload ? fileToUpload.name : null,
      });

      setIsSending(false);

      if (result.success) {
        const realMsg = result.data.message;
        let updatedConvToSync: ConversationItem | null = null;
        setConversations((prev) => {
          const next = prev.map((c) => {
            if (c.id === activeConv.id) {
              const deduplicated = deduplicateMessages(
                c.messages.map((m) =>
                  m.id === tempId
                    ? {
                        id: realMsg.id,
                        senderId: realMsg.sender_id,
                        isMe: true,
                        content: realMsg.content,
                        imageUrl: realMsg.image_url,
                        fileName: realMsg.file_name,
                        readAt: realMsg.read_at,
                        createdAt: realMsg.created_at,
                      }
                    : m,
                ),
              );
              const updated = {
                ...c,
                messages: deduplicated,
              };
              updatedConvToSync = updated;
              return updated;
            }
            return c;
          });
          saveStoredConversations("renter", currentUserId, next);
          return next;
        });
        if (updatedConvToSync) {
          syncConversationToRecipient(
            "renter",
            currentUserId,
            updatedConvToSync,
          );
        }
      } else {
        // Mark failed
        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeConv.id
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === tempId ? { ...m, failed: true } : m,
                  ),
                }
              : c,
          ),
        );
      }
    }
  };

  // Retry sending a failed message
  const handleRetryMessage = async (failedMsg: MessageItem) => {
    if (!activeConv) return;

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConv.id
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === failedMsg.id ? { ...m, failed: false } : m,
              ),
            }
          : c,
      ),
    );

    const result = await sendMessageAction({
      conversationId: activeConv.id,
      content: failedMsg.content,
      imageUrl: failedMsg.imageUrl,
      fileName: failedMsg.fileName,
    });

    if (result.success) {
      const realMsg = result.data.message;
      const realConvId = result.data.conversationId;
      let updatedConvToSync: ConversationItem | null = null;
      setConversations((prev) => {
        const next = prev.map((c) => {
          if (c.id === activeConv.id) {
            const deduplicated = deduplicateMessages(
              c.messages.map((m) =>
                m.id === failedMsg.id
                  ? {
                      id: realMsg.id,
                      senderId: realMsg.sender_id,
                      isMe: true,
                      content: realMsg.content,
                      imageUrl: realMsg.image_url,
                      fileName: realMsg.file_name,
                      readAt: realMsg.read_at,
                      createdAt: realMsg.created_at,
                    }
                  : m,
              ),
            );
            const updated = {
              ...c,
              id: realConvId,
              messages: deduplicated,
            };
            updatedConvToSync = updated;
            return updated;
          }
          return c;
        });
        saveStoredConversations("renter", currentUserId, next);
        return next;
      });
      if (updatedConvToSync) {
        syncConversationToRecipient("renter", currentUserId, updatedConvToSync);
      }
      if (activeConv.id !== realConvId) {
        setActiveConvId(realConvId);
      }
    } else {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConv.id
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === failedMsg.id ? { ...m, failed: true } : m,
                ),
              }
            : c,
        ),
      );
    }
  };

  const filtered = conversations
    .filter((c) => {
      if (deletedConvIds.includes(c.id)) return false;
      const q = searchQuery.toLowerCase();
      return (
        !q ||
        c.otherParty.name.toLowerCase().includes(q) ||
        (c.listing?.title && c.listing.title.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => {
      const aPinned = pinnedConvIds.includes(a.id);
      const bPinned = pinnedConvIds.includes(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      return 0;
    });

  return (
    <div className="flex h-full min-h-[500px] w-full flex-col overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
      {/* Notice Banner */}
      {displayNotice && (
        <div className="flex items-center justify-between border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{displayNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded p-1 text-amber-700 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900/50"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex flex-1 overflow-hidden">
        {/* Left Side: Conversation Directory */}
        <div className="flex w-full flex-col border-r border-zinc-200 md:w-80 lg:w-96 dark:border-zinc-800">
          {/* Header */}
          <div className="space-y-3 border-b border-zinc-100 p-3.5 dark:border-zinc-800/80">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                  Chats
                </h2>
                {totalUnread > 0 && (
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-purple-600 px-1.5 text-[11px] font-bold text-white">
                    {totalUnread}
                  </span>
                )}
              </div>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search messages or listings..."
                className="h-8.5 w-full rounded-xl border border-zinc-200 bg-zinc-50 pr-3 pl-9 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-purple-600 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-100 dark:focus:bg-zinc-800"
              />
            </div>
          </div>

          {/* Conversations List */}
          <div className="custom-scrollbar flex-1 divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800/50">
            {isNewThread && newThreadListing && (
              <div className="bg-purple-50/60 p-3.5 transition-colors dark:bg-purple-950/20">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-purple-600 text-xs font-bold text-white">
                    {getAvatarInitials(newThreadListing.landlord.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="truncate text-xs font-bold text-purple-900 dark:text-purple-200">
                        {newThreadListing.landlord.name}
                      </span>
                      <span className="text-[10px] font-bold text-purple-600 dark:text-purple-400">
                        New Thread
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] font-medium text-purple-700 dark:text-purple-300">
                      {newThreadListing.title}
                    </p>
                    <p className="mt-1 truncate text-xs text-zinc-500 italic dark:text-zinc-400">
                      Send a message to start chatting...
                    </p>
                  </div>
                </div>
              </div>
            )}

            {filtered.length === 0 && !isNewThread ? (
              <div className="flex flex-col items-center justify-center p-8 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-purple-50 text-purple-600 dark:bg-purple-950/50 dark:text-purple-400">
                  <Building className="h-6 w-6" />
                </div>
                <h3 className="mt-3 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  No conversations yet
                </h3>
                <p className="mt-1 max-w-[200px] text-xs text-zinc-500 dark:text-zinc-400">
                  Inquire about a listing to start coordinating with landlords!
                </p>
              </div>
            ) : (
              filtered.map((c) => {
                const isActive = c.id === activeConvId;
                const isPinned = pinnedConvIds.includes(c.id);
                return (
                  <div
                    key={c.id}
                    onClick={() => handleSelectConv(c.id)}
                    onContextMenu={(e) => handleContextMenu(e, c.id)}
                    className={`flex cursor-pointer items-start gap-3 p-3.5 transition-colors ${
                      isActive
                        ? "bg-purple-50/70 dark:bg-purple-950/25"
                        : "hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                    }`}
                  >
                    <div className="relative shrink-0">
                      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-purple-600 text-xs font-bold text-white">
                        {getAvatarInitials(c.otherParty.name)}
                      </div>
                      {c.unreadCount > 0 && (
                        <span className="absolute top-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-purple-600 dark:border-zinc-900" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 truncate">
                          <span
                            className={`truncate text-xs ${
                              c.unreadCount > 0
                                ? "font-bold text-zinc-950 dark:text-white"
                                : "font-semibold text-zinc-800 dark:text-zinc-200"
                            }`}
                          >
                            {c.otherParty.name}
                          </span>
                          {isPinned && (
                            <Pin className="h-3 w-3 shrink-0 rotate-45 text-purple-600 dark:text-purple-400" />
                          )}
                        </div>
                        <span
                          suppressHydrationWarning
                          className="text-[10px] text-zinc-400"
                        >
                          {formatRelativeTime(c.lastMessageTime || c.updatedAt)}
                        </span>
                      </div>

                      <p className="mt-0.5 truncate text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                        {c.listing
                          ? c.listing.title
                          : "Listing no longer available"}
                      </p>

                      <p
                        className={`mt-1 line-clamp-1 text-xs ${
                          c.unreadCount > 0
                            ? "font-semibold text-purple-700 dark:text-purple-300"
                            : "text-zinc-500 dark:text-zinc-400"
                        }`}
                      >
                        {c.lastMessage || "No messages yet"}
                      </p>
                    </div>

                    {c.unreadCount > 0 && (
                      <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-purple-600 px-1 text-[10px] font-bold text-white">
                        {c.unreadCount}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Side: Active Thread */}
        <div className="hidden flex-1 flex-col md:flex">
          {isNewThread && newThreadListing ? (
            <>
              {/* Header for New Thread */}
              <div className="flex items-center justify-between border-b border-zinc-200 bg-white px-5 py-3 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-purple-600 text-xs font-bold text-white">
                    {getAvatarInitials(newThreadListing.landlord.name)}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      {newThreadListing.landlord.name}
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Inquiring about {newThreadListing.title}
                    </p>
                  </div>
                </div>
              </div>

              {/* Pinned Listing Banner */}
              <div className="border-b border-zinc-200 bg-zinc-50 px-5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 truncate">
                    <Pin className="h-3.5 w-3.5 shrink-0 text-purple-600" />
                    <span className="font-bold text-zinc-900 dark:text-zinc-100">
                      {newThreadListing.title}
                    </span>
                    <span className="text-zinc-400">•</span>
                    <span className="text-zinc-600 dark:text-zinc-300">
                      ₱{newThreadListing.monthlyRent.toLocaleString()} / mo
                    </span>
                  </div>
                </div>
              </div>

              {/* Empty Stream */}
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-purple-50 text-purple-600 dark:bg-purple-950 dark:text-purple-400">
                  <Send className="h-5 w-5" />
                </div>
                <h4 className="mt-3 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Start the conversation
                </h4>
                <p className="mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
                  Ask {newThreadListing.landlord.name} questions about rent,
                  visit availability, or room rules directly.
                </p>
              </div>
            </>
          ) : activeConv ? (
            <>
              {/* Active Conversation Header */}
              <div className="flex items-center justify-between border-b border-zinc-200 bg-white px-5 py-3 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center gap-3">
                  <div className="relative shrink-0">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-purple-600 text-xs font-bold text-white">
                      {getAvatarInitials(activeConv.otherParty.name)}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        {activeConv.otherParty.name}
                      </h3>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                        <ShieldCheck className="h-3 w-3" />
                        Landlord
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {activeConv.listing
                        ? activeConv.listing.title
                        : "Listing no longer available"}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsInfoOpen(!isInfoOpen)}
                  title="Conversation Information"
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                    isInfoOpen
                      ? "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300"
                      : "text-purple-600 hover:bg-purple-50 dark:text-purple-400 dark:hover:bg-purple-950/40"
                  }`}
                >
                  <Info className="h-5 w-5" />
                </button>
              </div>

              {/* Sub-Header Pinned Banner */}
              <div className="border-b border-zinc-200 bg-zinc-50 px-5 py-2 transition-colors dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex w-full items-center justify-between text-xs">
                  {activeConv.listing ? (
                    <div className="flex items-center gap-2 overflow-hidden text-zinc-700 dark:text-zinc-300">
                      <Pin className="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500" />
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {activeConv.listing.title}
                      </span>
                      <span className="text-zinc-400">•</span>
                      <span className="truncate text-zinc-500 dark:text-zinc-400">
                        ₱{activeConv.listing.monthlyRent.toLocaleString()} / mo
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 font-semibold text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>Listing no longer available</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Messages Stream */}
              <div className="relative flex flex-1 overflow-hidden">
                <div className="custom-scrollbar flex-1 space-y-3.5 overflow-y-auto p-5">
                  {activeConv.messages.map((m) => {
                    const isMe = m.isMe;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                      >
                        <div
                          className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed shadow-2xs ${
                            isMe
                              ? m.failed
                                ? "border border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
                                : "rounded-br-xs bg-purple-600 text-white"
                              : "rounded-bl-xs bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100"
                          }`}
                        >
                          {m.imageUrl &&
                            (isImageAttachment(m.imageUrl, m.fileName) ? (
                              <div className="mb-2 overflow-hidden rounded-xl">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={m.imageUrl}
                                  alt={m.fileName || "Attachment"}
                                  className="max-h-60 max-w-full cursor-pointer rounded-xl object-cover transition-opacity hover:opacity-95"
                                  onClick={() =>
                                    window.open(m.imageUrl || "", "_blank")
                                  }
                                />
                              </div>
                            ) : (
                              <div className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white/95 p-2.5 text-zinc-800 shadow-2xs backdrop-blur-xs dark:border-zinc-700/80 dark:bg-zinc-800/95 dark:text-zinc-100">
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <div
                                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                                      getFileIcon(m.fileName).color
                                    }`}
                                  >
                                    {(() => {
                                      const IconComp = getFileIcon(
                                        m.fileName,
                                      ).icon;
                                      return <IconComp className="h-5 w-5" />;
                                    })()}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="max-w-[140px] truncate text-xs font-semibold sm:max-w-xs">
                                      {m.fileName || "Document"}
                                    </p>
                                    <p className="text-[10px] text-zinc-400 uppercase">
                                      {m.fileName?.split(".").pop() || "FILE"}
                                    </p>
                                  </div>
                                </div>
                                <a
                                  href={m.imageUrl}
                                  download={m.fileName || "download"}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 transition-colors hover:bg-zinc-200 dark:bg-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-600"
                                  title="Download / Open file"
                                >
                                  <Download className="h-4 w-4" />
                                </a>
                              </div>
                            ))}
                          {m.content && <div>{m.content}</div>}
                        </div>

                        <div className="mt-1 flex items-center gap-1.5 px-1 text-[10px] text-zinc-400">
                          <span suppressHydrationWarning>
                            {formatMessageTime(m.createdAt)}
                          </span>
                          {isMe && !m.failed && (
                            <CheckCheck
                              className={`h-3 w-3 ${
                                m.readAt
                                  ? "text-purple-600 dark:text-purple-400"
                                  : "text-zinc-400"
                              }`}
                            />
                          )}
                          {m.failed && (
                            <div className="flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                              <span>Not sent</span>
                              <button
                                type="button"
                                onClick={() => handleRetryMessage(m)}
                                className="inline-flex items-center gap-0.5 hover:underline"
                              >
                                <RotateCcw className="h-2.5 w-2.5" />
                                Retry
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                {/* Right Info Drawer */}
                {isInfoOpen && (
                  <div className="w-72 shrink-0 space-y-4 overflow-y-auto border-l border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
                    <div className="flex items-center justify-between border-b border-zinc-100 pb-2 dark:border-zinc-800">
                      <h4 className="text-xs font-bold tracking-wider text-zinc-900 uppercase dark:text-zinc-100">
                        Details
                      </h4>
                      <button
                        type="button"
                        onClick={() => setIsInfoOpen(false)}
                        className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="text-center">
                      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-purple-600 text-base font-bold text-white shadow-xs">
                        {getAvatarInitials(activeConv.otherParty.name)}
                      </div>
                      <h5 className="mt-2 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        {activeConv.otherParty.name}
                      </h5>
                      <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        Landlord
                      </p>
                    </div>

                    <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-900">
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                        Listing Information
                      </div>
                      {activeConv.listing ? (
                        <>
                          <div className="text-zinc-700 dark:text-zinc-300">
                            {activeConv.listing.title}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {activeConv.listing.address}
                          </div>
                          <div className="font-bold text-purple-700 dark:text-purple-400">
                            ₱{activeConv.listing.monthlyRent.toLocaleString()} /
                            mo
                          </div>
                        </>
                      ) : (
                        <div className="font-medium text-amber-600 dark:text-amber-400">
                          This listing is no longer available.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500">
                <Building className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Select a conversation
              </h3>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Choose a conversation from the sidebar to view message history.
              </p>
            </div>
          )}

          {/* Composer Input Footer */}
          {(isNewThread || activeConv) && (
            <div className="border-t border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              {selectedFile && (
                <div className="flex items-center gap-3 border-b border-zinc-200 bg-zinc-50 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-800/80">
                  <div className="relative">
                    {previewUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={previewUrl}
                        alt="Attachment preview"
                        className="h-14 w-14 rounded-xl border border-zinc-200 object-cover shadow-xs dark:border-zinc-700"
                      />
                    ) : (
                      <div
                        className={`flex h-14 w-14 items-center justify-center rounded-xl border shadow-xs ${
                          getFileIcon(selectedFile.name).color
                        }`}
                      >
                        {(() => {
                          const IconComp = getFileIcon(selectedFile.name).icon;
                          return <IconComp className="h-7 w-7" />;
                        })()}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={handleRemoveAttachment}
                      title="Remove attachment"
                      className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900 text-white shadow-sm hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="min-w-0 text-xs text-zinc-600 dark:text-zinc-400">
                    <p className="max-w-xs truncate font-semibold text-zinc-900 dark:text-zinc-100">
                      {selectedFile.name}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {((selectedFile.size || 0) / 1024).toFixed(0)} KB · Ready
                      to send
                    </p>
                  </div>
                </div>
              )}

              <form
                onSubmit={handleSendMessage}
                className="flex items-center gap-2 p-3.5"
              >
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileSelect}
                  className="hidden"
                />

                <input
                  ref={documentInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.rtf,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,text/csv"
                  onChange={handleFileSelect}
                  className="hidden"
                />

                <button
                  type="button"
                  title="Attach photo"
                  onClick={() => imageInputRef.current?.click()}
                  disabled={isSending || isUploadingPhoto}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-purple-600 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-purple-400"
                >
                  <ImageIcon className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  title="Attach document or file (PDF, Word, Excel, PPT)"
                  onClick={() => documentInputRef.current?.click()}
                  disabled={isSending || isUploadingPhoto}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-purple-600 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-purple-400"
                >
                  <Paperclip className="h-4 w-4" />
                </button>

                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={
                    isUploadingPhoto
                      ? "Uploading attachment..."
                      : "Type your message..."
                  }
                  disabled={isSending || isUploadingPhoto}
                  className="h-9 flex-1 rounded-full border-0 bg-zinc-100 px-4 text-xs text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:ring-2 focus:ring-purple-600/30 focus:outline-none dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-zinc-800"
                />

                <button
                  type="submit"
                  disabled={
                    (!inputText.trim() && !selectedFile) ||
                    isSending ||
                    isUploadingPhoto
                  }
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-purple-600 text-white shadow-2xs transition-colors hover:bg-purple-700 disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Right-click Floating Context Menu */}
      {contextMenu && (
        <div
          style={{ top: contextMenu.y, left: contextMenu.x }}
          className="fixed z-50 min-w-44 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => handleTogglePin(contextMenu.convId)}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Pin className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
            <span>
              {pinnedConvIds.includes(contextMenu.convId)
                ? "Unpin chat"
                : "Pin to top"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              const target = conversations.find(
                (c) => c.id === contextMenu.convId,
              );
              if (target) {
                setDeleteModalConv(target);
                setContextMenu(null);
              }
            }}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete chat</span>
          </button>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteModalConv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
              <Trash2 className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-bold text-zinc-950 dark:text-zinc-50">
              Delete conversation?
            </h3>
            <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
              Are you sure you want to delete this chat with{" "}
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                {deleteModalConv.otherParty.name}
              </span>
              ? This will remove the conversation from your chats list.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setDeleteModalConv(null)}
                className="flex h-10 flex-1 items-center justify-center rounded-xl border border-zinc-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="flex h-10 flex-1 items-center justify-center rounded-xl bg-rose-600 text-xs font-bold text-white shadow-xs hover:bg-rose-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
