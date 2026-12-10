"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft,
  Search,
  Send,
  Info,
  Pin,
  CheckCheck,
  X,
  AlertCircle,
  RotateCcw,
  Trash2,
  Paperclip,
  FileText,
  Download,
} from "lucide-react";
import type { ConversationItem, MessageItem } from "@/types/messages";
import {
  sendMessageAction,
  markMessagesAsReadAction,
  getAttachmentSignedUrlAction,
} from "@/lib/messages/actions";
import { uploadChatAttachment } from "@/lib/messages/upload-attachment";
import {
  loadStoredPinnedIds,
  saveStoredPinnedIds,
  loadStoredDeletedIds,
  saveStoredDeletedIds,
} from "@/lib/messages/persistence";
import { createClient } from "@/lib/supabase/client";

import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  MAX_ATTACHMENT_SIZE,
} from "@/lib/validations/message";

interface LandlordMessagesViewProps {
  initialConversations: ConversationItem[];
  initialActiveConversationId?: string;
  notice?: string | null;
  currentUserId: string;
  loadError?: boolean;
}

function isImageAttachment(fileName?: string | null): boolean {
  if (!fileName) return false;
  return /\.(jpe?g|jpe|jfif|png|webp)$/i.test(fileName);
}

function getAttachmentLabel(fileName?: string | null): string {
  if (!fileName) return "Attachment";
  const ext = fileName.split(".").pop()?.toLowerCase();
  if (ext === "pdf") return "PDF Document";
  return "Attachment";
}

function createTempMessageId(): string {
  return `temp-${Date.now()}`;
}

function getNowIso(): string {
  return new Date().toISOString();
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
      .toUpperCase() || "R"
  );
}

export default function LandlordMessagesView({
  initialConversations,
  initialActiveConversationId,
  notice: initialNotice = null,
  currentUserId,
  loadError = false,
}: LandlordMessagesViewProps) {
  const router = useRouter();
  const [conversations, setConversations] =
    useState<ConversationItem[]>(initialConversations);
  const [activeConvId, setActiveConvId] = useState<string | null>(
    initialActiveConversationId || null,
  );
  const [notice, setNotice] = useState<string | null>(initialNotice);

  const [searchQuery, setSearchQuery] = useState("");
  const [inputText, setInputText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const filePreviewUrlRef = useRef<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const failedFilesRef = useRef<Map<string, File>>(new Map());
  const refreshedImageIdsRef = useRef<Set<string>>(new Set());
  const [isSending, setIsSending] = useState(false);
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  useEffect(() => {
    filePreviewUrlRef.current = filePreviewUrl;
  }, [filePreviewUrl]);

  useEffect(() => {
    return () => {
      if (filePreviewUrlRef.current) {
        URL.revokeObjectURL(filePreviewUrlRef.current);
      }
    };
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (
      !(ALLOWED_ATTACHMENT_MIME_TYPES as readonly string[]).includes(file.type)
    ) {
      setFileError(
        "Only JPEG, PNG, WebP images and PDF documents are allowed.",
      );
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (file.size > MAX_ATTACHMENT_SIZE) {
      setFileError("File size must be 10 MB or less.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setFileError(null);
    setSelectedFile(file);
    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    if (file.type.startsWith("image/")) {
      setFilePreviewUrl(URL.createObjectURL(file));
    } else {
      setFilePreviewUrl(null);
    }
  };

  const handleRemoveFile = () => {
    if (filePreviewUrl) {
      URL.revokeObjectURL(filePreviewUrl);
      setFilePreviewUrl(null);
    }
    setSelectedFile(null);
    setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const [pinnedConvIds, setPinnedConvIds] = useState<string[]>([]);
  const [deletedConvIds, setDeletedConvIds] = useState<string[]>([]);

  // Load client UI preferences in an effect after first render to prevent SSR hydration mismatch
  useEffect(() => {
    const timer = setTimeout(() => {
      setPinnedConvIds(loadStoredPinnedIds(currentUserId));
      setDeletedConvIds(loadStoredDeletedIds(currentUserId));
    }, 0);
    return () => clearTimeout(timer);
  }, [currentUserId]);

  // Right-click context menu
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    convId: string;
  } | null>(null);

  // Delete confirmation modal
  const [deleteModalConv, setDeleteModalConv] =
    useState<ConversationItem | null>(null);

  const messagesListRef = useRef<HTMLDivElement>(null);
  const activeConvIdRef = useRef<string | null>(activeConvId);
  const conversationsRef = useRef(conversations);

  useEffect(() => {
    activeConvIdRef.current = activeConvId;
  }, [activeConvId]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  // Adjust state when server revalidates props (https://react.dev/learn/you-might-not-need-an-effect)
  const [prevProps, setPrevProps] = useState({
    conversations: initialConversations,
    activeId: initialActiveConversationId,
  });

  if (
    prevProps.conversations !== initialConversations ||
    prevProps.activeId !== initialActiveConversationId
  ) {
    setPrevProps({
      conversations: initialConversations,
      activeId: initialActiveConversationId,
    });
    setConversations(initialConversations);
    if (initialActiveConversationId) {
      setActiveConvId(initialActiveConversationId);
    } else if (initialConversations.length > 0 && !activeConvId) {
      setActiveConvId(initialConversations[0].id);
    }
  }

  // Supabase Realtime subscription for incoming messages
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`landlord-realtime-${currentUserId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
        },
        async (payload) => {
          const newRow = payload.new as {
            id: string;
            conversation_id: string;
            sender_id: string;
            content: string;
            read_at: string | null;
            created_at: string;
            storage_path?: string | null;
            file_name?: string | null;
          };

          const isMe = newRow.sender_id === currentUserId;
          let fileUrl: string | undefined;

          if (newRow.storage_path) {
            const signed = await getAttachmentSignedUrlAction(
              newRow.storage_path,
            );
            if (signed) fileUrl = signed;
          }

          const newMsg: MessageItem = {
            id: newRow.id,
            senderId: newRow.sender_id,
            isMe,
            content: newRow.content,
            readAt: newRow.read_at,
            createdAt: newRow.created_at,
            storagePath: newRow.storage_path,
            fileName: newRow.file_name,
            fileUrl,
          };

          const exists = conversationsRef.current.some(
            (c) => c.id === newRow.conversation_id,
          );
          if (!exists) {
            // A renter's first message to this landlord created a new thread; refresh page
            router.refresh();
            return;
          }

          setConversations((prev) => {
            return prev.map((c) => {
              if (c.id === newRow.conversation_id) {
                if (c.messages.some((m) => m.id === newMsg.id)) {
                  return c;
                }
                const updated = [...c.messages, newMsg];
                const isActive = activeConvIdRef.current === c.id;
                const lastPreview =
                  newMsg.content ||
                  (newMsg.fileName ? `📎 ${newMsg.fileName}` : "📎 Attachment");
                return {
                  ...c,
                  lastMessage: lastPreview,
                  lastMessageTime: newMsg.createdAt,
                  updatedAt: newMsg.createdAt,
                  unreadCount:
                    isMe || isActive ? c.unreadCount : c.unreadCount + 1,
                  messages: updated,
                };
              }
              return c;
            });
          });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId, router]);

  // Active conversation state
  const activeConv = conversations.find((c) => c.id === activeConvId);

  // Notice is only shown if not dismissed AND if we don't have a matching active conversation
  const displayNotice =
    activeConv && notice?.includes("not be found") ? null : notice;

  // Close context menu on any outside click
  useEffect(() => {
    const handleClose = () => setContextMenu(null);
    window.addEventListener("click", handleClose);
    return () => window.removeEventListener("click", handleClose);
  }, []);

  // Scroll only the message list to the bottom on new messages (#367)
  // Using list.scrollTo instead of scrollIntoView prevents scrolling ancestor
  // containers (like the dashboard shell on shorter viewports) and pushing the
  // chat header off-screen.
  useEffect(() => {
    const list = messagesListRef.current;
    if (list) {
      list.scrollTo({ top: list.scrollHeight, behavior: "smooth" });
    }
  }, [conversations, activeConvId]);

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

  const handleDeleteClick = (conv: ConversationItem) => {
    setDeleteModalConv(conv);
    setContextMenu(null);
  };

  const handleConfirmDelete = () => {
    if (!deleteModalConv) return;
    const convId = deleteModalConv.id;
    setDeletedConvIds((prev) => {
      const next = prev.includes(convId) ? prev : [...prev, convId];
      saveStoredDeletedIds(currentUserId, next);
      return next;
    });
    if (activeConvId === convId) {
      const remaining = conversations.filter(
        (c) => c.id !== convId && !deletedConvIds.includes(c.id),
      );
      setActiveConvId(remaining.length > 0 ? remaining[0].id : null);
    }
    setDeleteModalConv(null);
  };

  // Handle conversation selection
  const handleSelectConv = (id: string) => {
    setActiveConvId(id);
    window.history.replaceState(
      null,
      "",
      `/dashboard/landlord/messages?conversation=${id}`,
    );

    const targetConv = conversations.find((c) => c.id === id);
    if (targetConv && targetConv.unreadCount > 0) {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === id
            ? {
                ...c,
                unreadCount: 0,
                messages: c.messages.map((m) =>
                  !m.isMe ? { ...m, readAt: new Date().toISOString() } : m,
                ),
              }
            : c,
        ),
      );
      markMessagesAsReadAction(id).catch(console.error);
    }
  };

  // Message submission handler (Text and/or Attachment)
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = inputText.trim();
    const file = selectedFile;
    if ((!text && !file) || isSending || !activeConvId) return;

    const previewUrl = filePreviewUrl;
    setIsSending(true);
    setInputText("");
    setSelectedFile(null);
    setFileError(null);
    setFilePreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";

    const tempId = createTempMessageId();
    const nowIso = getNowIso();

    const optimisticMsg: MessageItem = {
      id: tempId,
      senderId: currentUserId,
      isMe: true,
      content: text,
      readAt: null,
      createdAt: nowIso,
      fileName: file?.name,
      fileUrl: previewUrl || undefined,
    };

    setConversations((prev) =>
      prev.map((c) => {
        if (c.id === activeConvId) {
          return {
            ...c,
            lastMessage: text || (file ? `📎 ${file.name}` : ""),
            lastMessageTime: nowIso,
            updatedAt: nowIso,
            messages: [...c.messages, optimisticMsg],
          };
        }
        return c;
      }),
    );

    let storagePath: string | undefined;
    let fileName: string | undefined;

    if (file) {
      const supabase = createClient();
      const uploadRes = await uploadChatAttachment(
        supabase,
        activeConvId,
        file,
      );
      if (!uploadRes.ok) {
        failedFilesRef.current.set(tempId, file);
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id === activeConvId) {
              return {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === tempId ? { ...m, failed: true } : m,
                ),
              };
            }
            return c;
          }),
        );
        setNotice(uploadRes.error);
        setIsSending(false);
        return;
      }
      storagePath = uploadRes.storagePath;
      fileName = uploadRes.fileName;
    }

    try {
      const result = await sendMessageAction({
        conversationId: activeConvId,
        content: text,
        storagePath,
        fileName,
      });

      if (!result.ok) {
        if (file) failedFilesRef.current.set(tempId, file);
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id === activeConvId) {
              return {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === tempId
                    ? { ...m, failed: true, storagePath, fileName }
                    : m,
                ),
              };
            }
            return c;
          }),
        );
        setNotice(result.message);
        return;
      }

      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
      failedFilesRef.current.delete(tempId);

      const { message: realMsg } = result.data;
      let signedFileUrl: string | undefined = realMsg.file_url ?? undefined;
      if (realMsg.storage_path && !signedFileUrl) {
        const url = await getAttachmentSignedUrlAction(realMsg.storage_path);
        if (url) signedFileUrl = url;
      }

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id === activeConvId) {
            return {
              ...c,
              lastMessage:
                realMsg.content ||
                (realMsg.file_name
                  ? `📎 ${realMsg.file_name}`
                  : "📎 Attachment"),
              lastMessageTime: realMsg.created_at,
              updatedAt: realMsg.created_at,
              messages: c.messages.map((m) =>
                m.id === tempId
                  ? {
                      id: realMsg.id,
                      senderId: realMsg.sender_id,
                      isMe: true,
                      content: realMsg.content,
                      readAt: realMsg.read_at,
                      createdAt: realMsg.created_at,
                      storagePath: realMsg.storage_path,
                      fileName: realMsg.file_name,
                      fileUrl: signedFileUrl,
                    }
                  : m,
              ),
            };
          }
          return c;
        }),
      );
      router.refresh();
    } catch (err) {
      console.error("Send message error:", err);
      if (file) failedFilesRef.current.set(tempId, file);
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id === activeConvId) {
            return {
              ...c,
              messages: c.messages.map((m) =>
                m.id === tempId
                  ? { ...m, failed: true, storagePath, fileName }
                  : m,
              ),
            };
          }
          return c;
        }),
      );
      setNotice("We couldn't send your message. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  // Retry sending a failed message
  const handleRetryMessage = async (msg: MessageItem) => {
    if (!activeConvId || isSending) return;
    setIsSending(true);

    const pendingFile = failedFilesRef.current.get(msg.id);
    let storagePath = msg.storagePath;
    let fileName = msg.fileName;

    if (pendingFile && !storagePath) {
      const supabase = createClient();
      const uploadRes = await uploadChatAttachment(
        supabase,
        activeConvId,
        pendingFile,
      );
      if (!uploadRes.ok) {
        setIsSending(false);
        setNotice(uploadRes.error);
        return;
      }
      storagePath = uploadRes.storagePath;
      fileName = uploadRes.fileName;
    }

    setConversations((prev) =>
      prev.map((c) => {
        if (c.id === activeConvId) {
          return {
            ...c,
            messages: c.messages.map((m) =>
              m.id === msg.id
                ? { ...m, failed: false, storagePath, fileName }
                : m,
            ),
          };
        }
        return c;
      }),
    );

    try {
      const result = await sendMessageAction({
        conversationId: activeConvId,
        content: msg.content,
        storagePath: storagePath || undefined,
        fileName: fileName || undefined,
      });

      if (!result.ok) {
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id === activeConvId) {
              return {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === msg.id
                    ? { ...m, failed: true, storagePath, fileName }
                    : m,
                ),
              };
            }
            return c;
          }),
        );
        setNotice(result.message);
        return;
      }

      if (msg.fileUrl && msg.fileUrl.startsWith("blob:")) {
        URL.revokeObjectURL(msg.fileUrl);
      }
      failedFilesRef.current.delete(msg.id);

      const { message: realMsg } = result.data;
      let signedFileUrl: string | undefined = realMsg.file_url ?? undefined;
      if (realMsg.storage_path && !signedFileUrl) {
        const url = await getAttachmentSignedUrlAction(realMsg.storage_path);
        if (url) signedFileUrl = url;
      }

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id === activeConvId) {
            return {
              ...c,
              lastMessage:
                realMsg.content ||
                (realMsg.file_name
                  ? `📎 ${realMsg.file_name}`
                  : "📎 Attachment"),
              lastMessageTime: realMsg.created_at,
              updatedAt: realMsg.created_at,
              messages: c.messages.map((m) =>
                m.id === msg.id
                  ? {
                      id: realMsg.id,
                      senderId: realMsg.sender_id,
                      isMe: true,
                      content: realMsg.content,
                      readAt: realMsg.read_at,
                      createdAt: realMsg.created_at,
                      storagePath: realMsg.storage_path,
                      fileName: realMsg.file_name,
                      fileUrl: signedFileUrl,
                    }
                  : m,
              ),
            };
          }
          return c;
        }),
      );
      router.refresh();
    } catch (err) {
      console.error("Retry failed:", err);
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id === activeConvId) {
            return {
              ...c,
              messages: c.messages.map((m) =>
                m.id === msg.id
                  ? { ...m, failed: true, storagePath, fileName }
                  : m,
              ),
            };
          }
          return c;
        }),
      );
      setNotice("We couldn't send your message. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  // Refresh photo signed URL when expired (e.g. after 10 minutes)
  const handleImageError = async (
    messageId: string,
    storagePath?: string | null,
  ) => {
    if (!storagePath || refreshedImageIdsRef.current.has(messageId)) return;
    refreshedImageIdsRef.current.add(messageId);
    try {
      const freshUrl = await getAttachmentSignedUrlAction(storagePath);
      if (freshUrl) {
        setConversations((prev) =>
          prev.map((c) => ({
            ...c,
            messages: c.messages.map((m) =>
              m.id === messageId ? { ...m, fileUrl: freshUrl } : m,
            ),
          })),
        );
      }
    } catch (err) {
      console.error("Failed to refresh image signed URL:", err);
    }
  };

  // Open photo or document in new tab with a fresh signed URL
  const handleOpenAttachment = async (
    e: React.MouseEvent,
    storagePath?: string | null,
    currentUrl?: string | null,
  ) => {
    e.preventDefault();
    if (currentUrl && currentUrl.startsWith("blob:")) {
      window.open(currentUrl, "_blank");
      return;
    }
    if (storagePath) {
      const tab = window.open("", "_blank");
      try {
        const freshUrl = await getAttachmentSignedUrlAction(storagePath);
        if (freshUrl && tab) {
          tab.opener = null;
          tab.location.href = freshUrl;
          return;
        } else if (tab) {
          tab.close();
          setNotice("Couldn't open the file. Please try again.");
        }
      } catch (err) {
        console.error("Failed to generate fresh attachment URL:", err);
        if (tab) {
          tab.close();
          setNotice("Couldn't open the file. Please try again.");
        }
      }
      return;
    }
    if (currentUrl) {
      window.open(currentUrl, "_blank");
    }
  };

  // Filter conversations
  const visibleConversations = conversations
    .filter((c) => !deletedConvIds.includes(c.id))
    .filter((c) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const matchName = c.otherParty.name.toLowerCase().includes(q);
      const matchListing =
        c.listing?.title.toLowerCase().includes(q) ||
        c.listing?.city?.toLowerCase().includes(q);
      return matchName || matchListing;
    })
    .sort((a, b) => {
      const aPinned = pinnedConvIds.includes(a.id) ? 1 : 0;
      const bPinned = pinnedConvIds.includes(b.id) ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

  const iconBtnClass =
    "border-divider text-foreground hover:bg-subtle focus-visible:outline-ring grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg border bg-transparent transition-colors focus-visible:outline-2 pointer-coarse:size-11";
  const secondaryBtnClass =
    "border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border px-3 text-left text-[0.82rem] font-bold transition-colors focus-visible:outline-2 pointer-coarse:min-h-11";

  return (
    <section className="flex h-full min-h-0 w-full flex-1 flex-col">
      <h1 className="sr-only">Messages</h1>
      <div className="border-divider bg-surface grid min-h-0 flex-1 grid-cols-1 overflow-hidden rounded-xl border lg:grid-cols-[minmax(210px,0.77fr)_minmax(0,2fr)]">
        {/* ── Left Column: Conversation List ──────────────────────────── */}
        <aside
          aria-label="Conversations"
          className={`border-divider bg-subtle flex min-h-0 min-w-0 flex-col px-3 pt-4 pb-2 lg:border-r ${
            activeConvId ? "hidden lg:flex" : "flex"
          }`}
        >
          <label className="border-divider bg-surface text-muted-foreground focus-within:outline-ring mx-1 mb-3 flex min-h-[42px] items-center gap-2 rounded-lg border px-2.5 focus-within:outline-2 focus-within:outline-offset-2">
            <Search className="size-4 shrink-0" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search conversations"
              placeholder="Search conversations"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="text-foreground placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent py-2 text-sm focus:outline-none pointer-coarse:text-base"
            />
          </label>

          <div className="grid min-h-0 flex-1 content-start gap-1 overflow-y-auto overscroll-contain">
            {loadError ? (
              <div
                role="alert"
                className="bg-danger-bg text-danger m-1 flex items-start gap-2 rounded-lg p-3 text-xs"
              >
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-bold">Couldn&apos;t load conversations</p>
                  <p className="mt-0.5 opacity-90">
                    Please refresh the page to try again.
                  </p>
                </div>
              </div>
            ) : visibleConversations.length === 0 ? (
              <p className="text-muted-foreground grid min-h-[98px] place-items-center p-5 text-center text-sm">
                {searchQuery
                  ? "No matching conversations."
                  : "Messages from renters will appear here."}
              </p>
            ) : (
              visibleConversations.map((conv) => {
                const isSelected = conv.id === activeConvId;
                const isPinned = pinnedConvIds.includes(conv.id);

                return (
                  <button
                    key={conv.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectConv(conv.id)}
                    onContextMenu={(e) => handleContextMenu(e, conv.id)}
                    className={`focus-visible:outline-ring grid min-h-[68px] w-full min-w-0 cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2.5 rounded-lg border px-2 py-2.5 text-left transition-colors focus-visible:outline-2 ${
                      isSelected
                        ? "border-divider bg-surface"
                        : "hover:bg-surface border-transparent bg-transparent"
                    }`}
                  >
                    <span
                      className="bg-accent text-accent-foreground grid size-[34px] shrink-0 place-items-center rounded-full text-[0.72rem] font-extrabold"
                      aria-hidden="true"
                    >
                      {getAvatarInitials(conv.otherParty.name)}
                    </span>

                    <span className="min-w-0">
                      <strong className="block truncate text-[0.85rem] font-bold">
                        {conv.otherParty.name}
                      </strong>
                      {conv.listing && (
                        <span className="text-muted-foreground block truncate text-[0.73rem] leading-[1.4]">
                          {conv.listing.title}
                        </span>
                      )}
                      <span
                        className={`block truncate text-[0.73rem] leading-[1.4] ${
                          conv.unreadCount > 0
                            ? "text-foreground font-semibold"
                            : "text-muted-foreground"
                        }`}
                      >
                        {conv.lastMessage || "No messages yet"}
                      </span>
                    </span>

                    <span className="text-muted-foreground grid justify-items-end gap-1 text-[0.68rem] leading-snug whitespace-nowrap">
                      {conv.lastMessageTime && (
                        <span suppressHydrationWarning>
                          {formatRelativeTime(conv.lastMessageTime)}
                        </span>
                      )}
                      {isPinned && (
                        <Pin
                          className="text-accent-foreground size-3"
                          aria-label="Pinned"
                        />
                      )}
                      {conv.unreadCount > 0 && (
                        <span
                          aria-label={`${conv.unreadCount} unread`}
                          className="bg-primary text-primary-foreground grid min-h-5 min-w-5 place-items-center rounded-full px-1 text-[0.68rem] font-extrabold tabular-nums"
                        >
                          {conv.unreadCount}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* ── Right Column: Chat Thread ────────────────────────────────── */}
        <section
          aria-label={
            activeConv
              ? `Conversation with ${activeConv.otherParty.name}`
              : "Conversation"
          }
          className={`bg-surface grid min-h-0 min-w-0 flex-col overflow-hidden ${
            activeConv
              ? "grid-rows-[auto_minmax(0,1fr)_auto]"
              : "grid-rows-[minmax(0,1fr)]"
          } ${!activeConvId ? "hidden lg:grid" : "grid"}`}
        >
          {activeConv ? (
            <>
              {/* Header */}
              <header className="border-divider flex min-h-[70px] min-w-0 items-center gap-2.5 border-b px-3 py-2.5 sm:px-4.5">
                <button
                  type="button"
                  onClick={() => setActiveConvId(null)}
                  aria-label="Back to conversations"
                  className={iconBtnClass + " lg:hidden"}
                >
                  <ArrowLeft className="size-4" aria-hidden="true" />
                </button>
                <span
                  className="bg-accent text-accent-foreground grid size-[34px] shrink-0 place-items-center rounded-full text-[0.72rem] font-extrabold"
                  aria-hidden="true"
                >
                  {getAvatarInitials(activeConv.otherParty.name)}
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-[0.98rem] font-bold">
                    {activeConv.otherParty.name}
                  </h2>
                  {activeConv.listing ? (
                    <Link
                      href={`/dashboard/landlord/listings/${activeConv.listing.id}`}
                      className="text-muted-foreground hover:text-foreground block truncate text-[0.74rem] hover:underline"
                    >
                      {activeConv.listing.title}
                    </Link>
                  ) : (
                    <p className="text-muted-foreground text-[0.74rem]">
                      Listing no longer available
                    </p>
                  )}
                </div>

                <div className="ml-auto flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsInfoOpen(!isInfoOpen)}
                    aria-label="Conversation details"
                    aria-expanded={isInfoOpen}
                    title="Conversation details"
                    className={`${iconBtnClass} ${isInfoOpen ? "bg-subtle" : ""}`}
                  >
                    <Info className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </header>

              {/* Chat Body & Optional Details Pane */}
              <div
                className={`grid min-h-0 grid-rows-[minmax(0,1fr)] overflow-hidden ${
                  isInfoOpen
                    ? "grid-cols-1 grid-rows-[auto_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_minmax(180px,0.4fr)] xl:grid-rows-[minmax(0,1fr)]"
                    : "grid-cols-1"
                }`}
              >
                <div className="flex min-h-0 min-w-0 flex-col overflow-hidden">
                  {displayNotice && (
                    <div className="bg-warn-bg text-warn flex shrink-0 items-center justify-between gap-2 px-4 py-2 text-xs">
                      <div className="flex items-center gap-2">
                        <AlertCircle
                          className="size-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{displayNotice}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setNotice(null)}
                        aria-label="Dismiss notice"
                        className="cursor-pointer hover:opacity-75"
                      >
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  <div
                    ref={messagesListRef}
                    role="log"
                    aria-label="Conversation messages"
                    tabIndex={0}
                    className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-3 pt-5 pb-4 sm:px-4.5"
                  >
                    {activeConv.messages.length === 0 ? (
                      <p className="text-muted-foreground m-auto text-center text-sm">
                        No messages in this conversation yet.
                      </p>
                    ) : (
                      activeConv.messages.map((m) => {
                        const isMe = m.isMe;
                        return (
                          <article
                            key={m.id}
                            aria-label={isMe ? "You" : "Renter"}
                            className={`border-divider grid max-w-[min(84%,500px)] gap-1 border px-3 py-2.5 wrap-anywhere ${
                              isMe
                                ? "bg-accent text-foreground self-end rounded-[10px_3px_10px_10px]"
                                : "bg-subtle text-foreground self-start rounded-[3px_10px_10px_10px]"
                            } ${m.failed ? "opacity-85" : ""}`}
                          >
                            {m.fileUrl ? (
                              isImageAttachment(m.fileName) ? (
                                <a
                                  href={m.fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) =>
                                    handleOpenAttachment(
                                      e,
                                      m.storagePath,
                                      m.fileUrl,
                                    )
                                  }
                                  className="block overflow-hidden rounded-md hover:opacity-90"
                                >
                                  <Image
                                    src={m.fileUrl}
                                    alt={m.fileName || "Chat photo"}
                                    width={280}
                                    height={180}
                                    unoptimized
                                    onError={() =>
                                      handleImageError(m.id, m.storagePath)
                                    }
                                    className="max-h-[180px] w-[min(100%,280px)] rounded-md object-cover"
                                  />
                                </a>
                              ) : (
                                <a
                                  href={m.fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  download={m.fileName || "document"}
                                  onClick={(e) =>
                                    handleOpenAttachment(
                                      e,
                                      m.storagePath,
                                      m.fileUrl,
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 text-[0.8rem] font-bold hover:underline"
                                >
                                  <Download
                                    className="size-4 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">
                                    {m.fileName ||
                                      getAttachmentLabel(m.fileName)}
                                  </span>
                                </a>
                              )
                            ) : m.storagePath ? (
                              <div className="flex items-center gap-1.5 text-xs italic">
                                <Paperclip className="size-3.5 shrink-0" />
                                <span className="truncate">
                                  {m.fileName || "Attachment"}
                                </span>
                              </div>
                            ) : null}

                            {m.content && (
                              <p className="text-[0.87rem] leading-[1.5] whitespace-pre-wrap">
                                {m.content}
                              </p>
                            )}

                            {m.failed ? (
                              <div className="text-danger flex items-center justify-between gap-2 text-[0.74rem]">
                                <span>Couldn&apos;t send</span>
                                <button
                                  type="button"
                                  onClick={() => handleRetryMessage(m)}
                                  className="border-divider bg-surface text-foreground hover:bg-subtle inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md border px-2 text-xs font-bold"
                                >
                                  <RotateCcw
                                    className="size-3"
                                    aria-hidden="true"
                                  />
                                  Retry
                                </button>
                              </div>
                            ) : (
                              <time
                                suppressHydrationWarning
                                className="text-muted-foreground inline-flex items-center gap-1 justify-self-end text-[0.67rem]"
                              >
                                {formatMessageTime(m.createdAt)}
                                {isMe && (
                                  <CheckCheck
                                    className={`size-3 ${
                                      m.readAt
                                        ? "text-accent-foreground"
                                        : "text-muted-foreground"
                                    }`}
                                    aria-hidden="true"
                                  />
                                )}
                              </time>
                            )}
                          </article>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Inline Conversation Details Drawer */}
                {isInfoOpen && (
                  <aside
                    aria-label="Conversation information"
                    className="border-divider row-start-1 min-h-0 min-w-0 overflow-y-auto border-b px-3.5 py-4 xl:row-start-auto xl:border-b-0 xl:border-l"
                  >
                    {activeConv.listing && (
                      <>
                        <h3 className="mb-2 text-[0.86rem] font-bold">
                          Listing
                        </h3>
                        <p className="text-[0.78rem] font-semibold wrap-anywhere">
                          {activeConv.listing.title}
                        </p>
                        {activeConv.listing.address && (
                          <p className="text-muted-foreground mt-0.5 text-xs">
                            {activeConv.listing.address}
                          </p>
                        )}
                        <p className="text-muted-foreground mt-0.5 text-xs tabular-nums">
                          ₱
                          {activeConv.listing.monthlyRent.toLocaleString(
                            "en-PH",
                          )}
                          /month
                        </p>
                        <Link
                          href={`/dashboard/landlord/listings/${activeConv.listing.id}`}
                          className={secondaryBtnClass + " mt-2.5 w-full"}
                        >
                          View listing
                        </Link>
                        <hr className="border-divider my-3.5" />
                      </>
                    )}

                    <h3 className="mb-2 text-[0.86rem] font-bold">
                      Conversation
                    </h3>
                    <div className="grid gap-2">
                      <button
                        type="button"
                        onClick={() => handleTogglePin(activeConv.id)}
                        className={secondaryBtnClass + " w-full"}
                      >
                        <Pin className="size-4 shrink-0" aria-hidden="true" />
                        {pinnedConvIds.includes(activeConv.id)
                          ? "Unpin conversation"
                          : "Pin conversation"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteClick(activeConv)}
                        className={secondaryBtnClass + " text-danger w-full"}
                      >
                        <Trash2
                          className="size-4 shrink-0"
                          aria-hidden="true"
                        />
                        Delete chat
                      </button>
                    </div>
                  </aside>
                )}
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSendMessage}
                className="border-divider grid grid-cols-[auto_minmax(0,1fr)_auto] items-end gap-2 border-t px-3 py-3 sm:px-4.5"
              >
                {selectedFile && (
                  <div className="text-muted-foreground col-span-3 flex items-center gap-2 text-[0.79rem] wrap-anywhere">
                    {filePreviewUrl ? (
                      <div className="border-divider relative size-8 shrink-0 overflow-hidden rounded-md border">
                        <Image
                          src={filePreviewUrl}
                          alt="Preview"
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      </div>
                    ) : (
                      <FileText className="size-4 shrink-0" />
                    )}
                    <span className="text-foreground truncate font-semibold">
                      {selectedFile.name}
                    </span>
                    <span className="shrink-0 text-xs">
                      ({(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)
                    </span>
                    <button
                      type="button"
                      onClick={handleRemoveFile}
                      className="text-foreground ml-auto cursor-pointer underline"
                    >
                      Remove attachment
                    </button>
                  </div>
                )}

                <div>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileSelect}
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isSending}
                    aria-label="Attach file"
                    title="Attach a JPEG, PNG, WebP, or PDF up to 10 MB"
                    className={iconBtnClass + " disabled:opacity-40"}
                  >
                    <Paperclip className="size-4" aria-hidden="true" />
                  </button>
                </div>

                <input
                  type="text"
                  aria-label="Message"
                  maxLength={2000}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={
                    selectedFile
                      ? "Add a caption (optional)…"
                      : "Write a message…"
                  }
                  disabled={isSending}
                  className="border-divider bg-subtle text-foreground placeholder:text-muted-foreground focus-visible:outline-ring min-h-[42px] min-w-0 rounded-lg border px-3 py-2 text-sm focus-visible:outline-2 pointer-coarse:text-base"
                />

                <button
                  type="submit"
                  disabled={(!inputText.trim() && !selectedFile) || isSending}
                  className="border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-lg border px-3.5 text-[0.82rem] font-bold transition-colors focus-visible:outline-2 disabled:cursor-default disabled:opacity-55 pointer-coarse:min-h-11"
                >
                  <Send className="size-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Send</span>
                </button>

                {fileError && (
                  <p
                    role="status"
                    className="text-danger col-span-2 col-start-2 text-[0.78rem]"
                  >
                    {fileError}
                  </p>
                )}
              </form>
            </>
          ) : (
            <div className="text-muted-foreground grid min-h-[310px] place-items-center p-6 text-center">
              {loadError ? (
                <div
                  role="alert"
                  className="bg-danger-bg text-danger max-w-sm rounded-lg p-4 text-sm"
                >
                  <p className="font-bold">Couldn&apos;t load conversations</p>
                  <p className="mt-1 text-xs opacity-90">
                    Please refresh the page to try again.
                  </p>
                </div>
              ) : (
                <p className="text-sm">
                  Choose a conversation to view its messages.
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      {/* ── Context Menu ────────────────────────────────────────────── */}
      {contextMenu && (
        <div
          style={{ top: contextMenu.y, left: contextMenu.x }}
          className="border-divider bg-surface text-foreground fixed z-50 w-44 rounded-lg border p-1 shadow-xl"
        >
          <button
            type="button"
            onClick={() => handleTogglePin(contextMenu.convId)}
            className="hover:bg-subtle flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-md px-2.5 text-xs font-semibold"
          >
            <Pin className="size-3.5" aria-hidden="true" />
            {pinnedConvIds.includes(contextMenu.convId)
              ? "Unpin conversation"
              : "Pin conversation"}
          </button>
          <button
            type="button"
            onClick={() => {
              const conv = conversations.find(
                (c) => c.id === contextMenu.convId,
              );
              if (conv) handleDeleteClick(conv);
            }}
            className="text-danger hover:bg-subtle flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-md px-2.5 text-xs font-semibold"
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            Delete chat
          </button>
        </div>
      )}

      {/* ── Delete Confirmation Modal ─────────────────────────────────── */}
      {deleteModalConv && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ld-inbox-delete-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div className="border-divider bg-surface text-foreground w-full max-w-[420px] rounded-xl border p-6 shadow-2xl">
            <h2 id="ld-inbox-delete-title" className="text-lg font-bold">
              Delete chat
            </h2>
            <p className="text-muted-foreground mt-2 text-sm">
              Remove the conversation with{" "}
              <strong className="text-foreground">
                {deleteModalConv.otherParty.name}
              </strong>{" "}
              from your inbox on this browser?
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteModalConv(null)}
                className={secondaryBtnClass}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-lg border px-4 text-[0.82rem] font-bold transition-colors focus-visible:outline-2"
              >
                Delete chat
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
