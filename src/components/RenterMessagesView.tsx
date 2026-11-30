"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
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
  Paperclip,
  FileText,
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
  ensureConversationAction,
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

interface RenterMessagesViewProps {
  initialConversations: ConversationItem[];
  initialActiveConversationId?: string;
  initialNewThreadListing?: NewThreadListing | null;
  notice?: string | null;
  currentUserId: string;
  loadError?: boolean;
}

function isImageAttachment(fileName?: string | null): boolean {
  if (!fileName) return true;
  return /\.(jpe?g|jpe|jfif|png|webp)$/i.test(fileName);
}

function getAttachmentLabel(fileName?: string | null): string {
  if (!fileName) return "Document";
  const ext = fileName.split(".").pop()?.toLowerCase();
  if (ext === "pdf") return "PDF Document";
  if (ext === "doc" || ext === "docx") return "Word Document";
  if (ext === "xls" || ext === "xlsx") return "Spreadsheet";
  if (ext === "ppt" || ext === "pptx") return "Presentation";
  return ext ? `${ext.toUpperCase()} File` : "Document";
}

function createTempMessageId(): string {
  return `temp-${Date.now()}`;
}

function createTempConversationId(): string {
  return `temp-conv-${Date.now()}`;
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
      .toUpperCase() || "L"
  );
}

export default function RenterMessagesView({
  initialConversations,
  initialActiveConversationId,
  initialNewThreadListing = null,
  notice: initialNotice = null,
  currentUserId,
  loadError = false,
}: RenterMessagesViewProps) {
  const router = useRouter();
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
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const filePreviewUrlRef = useRef<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const failedFilesRef = useRef<Map<string, File>>(new Map());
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

  const ALLOWED_MIME_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
  ];
  const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      setFileError(
        "Only JPEG, PNG, WebP images and PDF documents are allowed.",
      );
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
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
      const deleted = loadStoredDeletedIds(currentUserId);
      setDeletedConvIds(deleted);
      if (activeConvId && deleted.includes(activeConvId)) {
        const remaining = conversations.filter((c) => !deleted.includes(c.id));
        setActiveConvId(remaining.length > 0 ? remaining[0].id : null);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [currentUserId, activeConvId, conversations]);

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
    newThreadListing: initialNewThreadListing,
  });

  if (
    prevProps.conversations !== initialConversations ||
    prevProps.activeId !== initialActiveConversationId ||
    prevProps.newThreadListing !== initialNewThreadListing
  ) {
    setPrevProps({
      conversations: initialConversations,
      activeId: initialActiveConversationId,
      newThreadListing: initialNewThreadListing,
    });
    setConversations(initialConversations);
    if (initialNewThreadListing) {
      const existing = initialConversations.find(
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
    } else if (initialConversations.length > 0 && !activeConvId) {
      setActiveConvId(initialConversations[0].id);
    }
  }

  // Supabase Realtime subscription for incoming messages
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
                  (newMsg.fileName
                    ? `Attachment: ${newMsg.fileName}`
                    : "Attachment");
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
  const isNewThread = Boolean(!activeConvId && newThreadListing);
  const activeConv = conversations.find(
    (c) => c.id === activeConvId && !deletedConvIds.includes(c.id),
  );

  // Notice is only shown if not dismissed AND if we don't have a matching active conversation
  const displayNotice =
    activeConv && notice?.includes("not be found") ? null : notice;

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

  const totalUnread = conversations
    .filter((c) => !deletedConvIds.includes(c.id))
    .reduce((acc, c) => acc + c.unreadCount, 0);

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

  // Mark active conversation messages as read and revalidate layout badge
  useEffect(() => {
    if (!activeConvId) return;
    const targetConv = conversations.find((c) => c.id === activeConvId);
    if (targetConv && targetConv.unreadCount > 0) {
      markMessagesAsReadAction(activeConvId)
        .then((res) => {
          if (res.ok) {
            setConversations((prev) =>
              prev.map((c) =>
                c.id === activeConvId
                  ? {
                      ...c,
                      unreadCount: 0,
                      messages: c.messages.map((m) =>
                        !m.isMe
                          ? { ...m, readAt: new Date().toISOString() }
                          : m,
                      ),
                    }
                  : c,
              ),
            );
            router.refresh();
          }
        })
        .catch(console.error);
    }
  }, [activeConvId, conversations, router]);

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
      markMessagesAsReadAction(id)
        .then((res) => {
          if (res.ok) router.refresh();
        })
        .catch(console.error);
    }
  };

  // Message submission handler (Text and/or Attachment)
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = inputText.trim();
    const file = selectedFile;
    if ((!text && !file) || isSending) return;

    const targetListingId = newThreadListing?.id;
    if (!activeConvId && !targetListingId) return;

    setIsSending(true);
    setInputText("");
    setSelectedFile(null);
    setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (filePreviewUrl) {
      URL.revokeObjectURL(filePreviewUrl);
      setFilePreviewUrl(null);
    }

    const tempId = createTempMessageId();
    const nowIso = getNowIso();

    const isStartingNewThread =
      !activeConvId && Boolean(targetListingId) && Boolean(newThreadListing);
    const newListing = newThreadListing;
    const tempConvId = isStartingNewThread ? createTempConversationId() : null;
    const initialConvId = activeConvId || tempConvId;

    const optimisticMsg: MessageItem = {
      id: tempId,
      senderId: currentUserId,
      isMe: true,
      content: text,
      readAt: null,
      createdAt: nowIso,
      fileName: file?.name,
      fileUrl: filePreviewUrl || undefined,
    };

    if (isStartingNewThread && newListing && tempConvId) {
      const optimisticConv: ConversationItem = {
        id: tempConvId,
        listingId: newListing.id,
        listing: {
          id: newListing.id,
          title: newListing.title,
          address: newListing.address,
          city: newListing.city,
          monthlyRent: newListing.monthlyRent,
          coverPhoto: newListing.coverPhoto,
        },
        otherParty: {
          id: newListing.landlord.id,
          name: newListing.landlord.name,
          role: "landlord",
          phoneNumber: newListing.landlord.phoneNumber,
          avatarUrl: null,
        },
        unreadCount: 0,
        lastMessage: text || (file ? `Attachment: ${file.name}` : ""),
        lastMessageTime: nowIso,
        updatedAt: nowIso,
        messages: [optimisticMsg],
      };

      setConversations((prev) => [
        optimisticConv,
        ...prev.filter((c) => c.id !== tempConvId),
      ]);
      setActiveConvId(tempConvId);
      setNewThreadListing(null);
    } else if (initialConvId) {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id === initialConvId) {
            return {
              ...c,
              lastMessage: text || (file ? `Attachment: ${file.name}` : ""),
              lastMessageTime: nowIso,
              updatedAt: nowIso,
              messages: [...c.messages, optimisticMsg],
            };
          }
          return c;
        }),
      );
    }

    let storagePath: string | undefined;
    let fileName: string | undefined;
    let actualConvId = initialConvId;

    // If starting a new thread with an attachment, ensure conversation row exists first
    // so the storage RLS policy allows uploading into <convId>/<filename>
    if (file && isStartingNewThread && targetListingId) {
      const ensured = await ensureConversationAction(targetListingId);
      if (!ensured.ok || !ensured.conversationId) {
        setIsSending(false);
        setNotice(ensured.message || "Failed to start conversation.");
        return;
      }
      actualConvId = ensured.conversationId;
    }

    if (file && actualConvId) {
      const supabase = createClient();
      const uploadRes = await uploadChatAttachment(
        supabase,
        actualConvId,
        file,
      );
      if (!uploadRes.ok) {
        // Upload failed: mark as failed ("Not sent") with Retry. File is not saved anywhere else.
        failedFilesRef.current.set(tempId, file);
        setConversations((prev) =>
          prev.map((c) => {
            if (
              c.id === initialConvId ||
              c.id === tempConvId ||
              c.id === actualConvId
            ) {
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
      const result = await sendMessageAction(
        isStartingNewThread && targetListingId && !file
          ? {
              listingId: targetListingId,
              content: text,
              storagePath,
              fileName,
            }
          : {
              conversationId:
                actualConvId && !actualConvId.startsWith("temp-conv-")
                  ? actualConvId
                  : undefined,
              listingId: isStartingNewThread ? targetListingId : undefined,
              content: text,
              storagePath,
              fileName,
            },
      );

      if (!result.ok) {
        if (file) failedFilesRef.current.set(tempId, file);
        setConversations((prev) =>
          prev.map((c) => {
            if (
              c.id === initialConvId ||
              c.id === tempConvId ||
              c.id === actualConvId
            ) {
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
        setNotice(result.message);
        return;
      }

      const { message: realMsg, conversationId: returnedConvId } = result.data;

      // Fetch signed URL for uploaded attachment
      let signedFileUrl: string | undefined = filePreviewUrl || undefined;
      if (realMsg.storage_path) {
        const url = await getAttachmentSignedUrlAction(realMsg.storage_path);
        if (url) signedFileUrl = url;
      }

      setConversations((prev) =>
        prev.map((c) => {
          if (
            c.id === initialConvId ||
            c.id === tempConvId ||
            c.id === actualConvId ||
            c.id === returnedConvId
          ) {
            return {
              ...c,
              id: returnedConvId,
              lastMessage:
                realMsg.content ||
                (realMsg.file_name
                  ? `Attachment: ${realMsg.file_name}`
                  : "Attachment"),
              lastMessageTime: realMsg.created_at,
              updatedAt: realMsg.created_at,
              messages: c.messages.map((m) =>
                m.id === tempId
                  ? {
                      ...m,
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
      setActiveConvId(returnedConvId);
      window.history.replaceState(
        null,
        "",
        `/dashboard/renter/messages?conversation=${returnedConvId}`,
      );
      router.refresh();
    } catch (err) {
      console.error("Send message error:", err);
      if (file) failedFilesRef.current.set(tempId, file);
      setConversations((prev) =>
        prev.map((c) => {
          if (
            c.id === initialConvId ||
            c.id === tempConvId ||
            c.id === actualConvId
          ) {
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
      failedFilesRef.current.delete(msg.id);
    }

    setConversations((prev) =>
      prev.map((c) => {
        if (c.id === activeConvId) {
          return {
            ...c,
            messages: c.messages.map((m) =>
              m.id === msg.id ? { ...m, failed: false } : m,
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
                  m.id === msg.id ? { ...m, failed: true } : m,
                ),
              };
            }
            return c;
          }),
        );
        setNotice(result.message);
        return;
      }

      const { message: realMsg } = result.data;
      let signedFileUrl: string | undefined = msg.fileUrl || undefined;
      if (realMsg.storage_path && !signedFileUrl) {
        const url = await getAttachmentSignedUrlAction(realMsg.storage_path);
        if (url) signedFileUrl = url;
      }

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id === activeConvId) {
            return {
              ...c,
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
    } catch (err) {
      console.error("Retry failed:", err);
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id === activeConvId) {
            return {
              ...c,
              messages: c.messages.map((m) =>
                m.id === msg.id ? { ...m, failed: true } : m,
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

  const showNewThreadInList =
    isNewThread &&
    Boolean(newThreadListing) &&
    (!searchQuery.trim() ||
      newThreadListing?.landlord.name
        .toLowerCase()
        .includes(searchQuery.toLowerCase()) ||
      newThreadListing?.title
        .toLowerCase()
        .includes(searchQuery.toLowerCase()));

  const hasNoConversations =
    visibleConversations.length === 0 && !showNewThreadInList;

  return (
    <div className="flex h-[calc(100vh-8rem)] w-full overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
      {/* ── Left Column: Conversation List ──────────────────────────── */}
      <div
        className={`flex w-full flex-col border-r border-zinc-200 bg-zinc-50/50 md:w-80 md:shrink-0 lg:w-96 dark:border-zinc-800 dark:bg-zinc-900/50 ${
          activeConvId || isNewThread ? "hidden md:flex" : "flex"
        }`}
      >
        {/* Header & Search */}
        <div className="space-y-3 border-b border-zinc-200 p-4 dark:border-zinc-800">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Messages
              </h2>
              {totalUnread > 0 && (
                <span className="flex h-5 items-center justify-center rounded-full bg-purple-600 px-1.5 text-[11px] font-bold text-white">
                  {totalUnread}
                </span>
              )}
            </div>
          </div>

          <div className="relative">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              placeholder="Search conversations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 w-full rounded-xl border border-zinc-200 bg-white pr-3 pl-9 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-purple-600 focus:ring-1 focus:ring-purple-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500"
            />
          </div>
        </div>

        {/* Conversation Items */}
        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {loadError ? (
            <div
              role="alert"
              className="m-2 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <div>
                <p className="font-semibold">
                  Couldn&apos;t load conversations
                </p>
                <p className="mt-0.5 text-rose-600 dark:text-rose-400">
                  Please refresh the page to try again.
                </p>
              </div>
            </div>
          ) : hasNoConversations ? (
            <div className="p-8 text-center">
              <p className="text-xs font-medium text-zinc-400">
                {searchQuery
                  ? "No matching conversations."
                  : "No conversations yet. Start a chat with a landlord from any listing!"}
              </p>
            </div>
          ) : (
            <>
              {showNewThreadInList && newThreadListing && (
                <div
                  onClick={() => {
                    setActiveConvId(null);
                  }}
                  className="group relative flex cursor-pointer items-start gap-3 rounded-2xl bg-purple-50 p-3 ring-1 ring-purple-600/30 transition-colors dark:bg-purple-950/30"
                >
                  <div className="relative shrink-0">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-purple-600 text-xs font-bold text-white shadow-2xs">
                      {getAvatarInitials(newThreadListing.landlord.name)}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        {newThreadListing.landlord.name}
                      </span>
                      <span className="rounded-full bg-purple-100 px-1.5 py-0.5 text-[9px] font-bold text-purple-700 dark:bg-purple-900/60 dark:text-purple-300">
                        New Thread
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] font-medium text-purple-600 dark:text-purple-400">
                      Inquiring about {newThreadListing.title}
                    </p>
                    <p className="mt-1 truncate text-xs text-zinc-400 italic dark:text-zinc-500">
                      Send a message to start chatting...
                    </p>
                  </div>
                </div>
              )}
              {visibleConversations.map((conv) => {
                const isSelected = conv.id === activeConvId && !isNewThread;
                const isPinned = pinnedConvIds.includes(conv.id);

                return (
                  <div
                    key={conv.id}
                    onClick={() => handleSelectConv(conv.id)}
                    onContextMenu={(e) => handleContextMenu(e, conv.id)}
                    className={`group relative flex cursor-pointer items-start gap-3 rounded-2xl p-3 transition-colors ${
                      isSelected
                        ? "bg-purple-50 dark:bg-purple-950/30"
                        : "hover:bg-zinc-100/80 dark:hover:bg-zinc-800/50"
                    }`}
                  >
                    {/* Avatar */}
                    <div className="relative shrink-0">
                      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-purple-600 text-xs font-bold text-white shadow-2xs">
                        {getAvatarInitials(conv.otherParty.name)}
                      </div>
                      {conv.unreadCount > 0 && (
                        <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-purple-600 px-1 text-[9px] font-bold text-white ring-2 ring-white dark:ring-zinc-900">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>

                    {/* Info */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5 truncate">
                          <span className="truncate text-xs font-bold text-zinc-900 dark:text-zinc-100">
                            {conv.otherParty.name}
                          </span>
                          {isPinned && (
                            <Pin className="h-3 w-3 shrink-0 rotate-45 text-purple-600 dark:text-purple-400" />
                          )}
                        </div>
                        {conv.lastMessageTime && (
                          <span
                            suppressHydrationWarning
                            className="shrink-0 text-[10px] text-zinc-400"
                          >
                            {formatRelativeTime(conv.lastMessageTime)}
                          </span>
                        )}
                      </div>

                      {conv.listing && (
                        <p className="flex items-center gap-1 truncate text-[11px] font-medium text-purple-600 dark:text-purple-400">
                          <Building className="h-3 w-3 shrink-0" />
                          <span className="truncate">{conv.listing.title}</span>
                        </p>
                      )}

                      <p
                        className={`truncate text-xs ${
                          conv.unreadCount > 0
                            ? "font-bold text-zinc-900 dark:text-zinc-100"
                            : "text-zinc-500 dark:text-zinc-400"
                        }`}
                      >
                        {conv.lastMessage || "No messages yet"}
                      </p>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>

      {/* ── Right Column: Chat Thread ────────────────────────────────── */}
      <div
        className={`flex flex-1 flex-col bg-white dark:bg-zinc-900 ${
          !activeConvId && !isNewThread ? "hidden md:flex" : "flex"
        }`}
      >
        {isNewThread && newThreadListing ? (
          /* New Thread Composer */
          <div className="flex flex-1 flex-col">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setNewThreadListing(null)}
                  className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 md:hidden dark:text-zinc-400 dark:hover:bg-zinc-800"
                >
                  <X className="h-5 w-5" />
                </button>
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-purple-600 text-xs font-bold text-white">
                  {getAvatarInitials(newThreadListing.landlord.name)}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    {newThreadListing.landlord.name}
                  </h3>
                  <p className="text-[11px] font-medium text-purple-600 dark:text-purple-400">
                    Inquiring about {newThreadListing.title}
                  </p>
                </div>
              </div>
            </div>

            {/* Listing Context Pill */}
            <div className="border-b border-zinc-100 bg-purple-50/50 p-4 dark:border-zinc-800 dark:bg-purple-950/10">
              <div className="flex items-center gap-3 rounded-2xl border border-purple-200/60 bg-white p-3 shadow-2xs dark:border-purple-900/40 dark:bg-zinc-900">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-purple-100 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400">
                  <Building className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="truncate text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    {newThreadListing.title}
                  </h4>
                  <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                    {newThreadListing.address}
                  </p>
                  <p className="text-xs font-bold text-purple-600 dark:text-purple-400">
                    ₱{newThreadListing.monthlyRent.toLocaleString()}/month
                  </p>
                </div>
              </div>
            </div>

            {/* Empty Chat Space */}
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-purple-100 text-purple-600 dark:bg-purple-950/40 dark:text-purple-400">
                <ShieldCheck className="h-7 w-7" />
              </div>
              <h4 className="mt-3 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Start Conversation
              </h4>
              <p className="mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
                Ask the landlord about room availability, amenities, house
                rules, or schedule a visit.
              </p>
            </div>

            {/* Message Input Form */}
            <div className="border-t border-zinc-200 p-3 dark:border-zinc-800">
              {/* Attachment Preview */}
              {selectedFile && (
                <div className="mb-2 flex items-center justify-between rounded-xl border border-purple-200 bg-purple-50/60 px-3 py-2 text-xs dark:border-purple-900/40 dark:bg-purple-950/20">
                  <div className="flex items-center gap-2 truncate">
                    {filePreviewUrl ? (
                      <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-lg border border-purple-200 dark:border-purple-800">
                        <Image
                          src={filePreviewUrl}
                          alt="Preview"
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      </div>
                    ) : (
                      <FileText className="h-5 w-5 shrink-0 text-red-500" />
                    )}
                    <div className="min-w-0 truncate">
                      <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                        {selectedFile.name}
                      </p>
                      <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveFile}
                    className="rounded-lg p-1 text-zinc-400 hover:bg-purple-100 hover:text-zinc-700 dark:hover:bg-purple-900/40 dark:hover:text-zinc-200"
                    title="Remove attachment"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
              {fileError && (
                <div className="mb-2 text-xs text-rose-600 dark:text-rose-400">
                  {fileError}
                </div>
              )}
              <form
                onSubmit={handleSendMessage}
                className="flex items-center gap-2"
              >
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
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800"
                  title="Attach photo or PDF document"
                >
                  <Paperclip className="h-4 w-4" />
                </button>
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={
                    selectedFile
                      ? "Add a caption (optional)..."
                      : "Type your message..."
                  }
                  disabled={isSending}
                  className="h-9 flex-1 rounded-full border-0 bg-zinc-100 px-4 text-xs text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:ring-2 focus:ring-purple-600/30 focus:outline-none dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-zinc-800"
                />
                <button
                  type="submit"
                  disabled={(!inputText.trim() && !selectedFile) || isSending}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-purple-600 text-white shadow-2xs transition-colors hover:bg-purple-700 disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        ) : activeConv ? (
          /* Active Thread */
          <div className="flex flex-1 flex-col">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveConvId(null)}
                  className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 md:hidden dark:text-zinc-400 dark:hover:bg-zinc-800"
                >
                  <X className="h-5 w-5" />
                </button>
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-purple-600 text-xs font-bold text-white">
                  {getAvatarInitials(activeConv.otherParty.name)}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    {activeConv.otherParty.name}
                  </h3>
                  {activeConv.listing ? (
                    <p className="text-[11px] font-medium text-purple-600 dark:text-purple-400">
                      {activeConv.listing.title}
                    </p>
                  ) : (
                    <p className="text-[11px] font-medium text-zinc-400">
                      Listing no longer available
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsInfoOpen(!isInfoOpen)}
                className={`rounded-lg p-2 transition-colors ${
                  isInfoOpen
                    ? "bg-purple-100 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400"
                    : "text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                }`}
                title="Conversation details"
              >
                <Info className="h-5 w-5" />
              </button>
            </div>

            {/* Notice Banner */}
            {displayNotice && (
              <div className="flex items-center justify-between bg-amber-50 px-4 py-2 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{displayNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  className="hover:opacity-75"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Chat Body & Messages */}
            <div className="flex flex-1 overflow-hidden">
              <div className="flex flex-1 flex-col space-y-4 overflow-y-auto p-4">
                {activeConv.messages.length === 0 ? (
                  <div className="m-auto text-center text-xs text-zinc-400">
                    No messages in this conversation yet.
                  </div>
                ) : (
                  activeConv.messages.map((m) => {
                    const isMe = m.isMe;

                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${
                          isMe ? "items-end" : "items-start"
                        }`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed break-words shadow-2xs sm:max-w-[70%] ${
                            isMe
                              ? "rounded-br-xs bg-purple-600 text-white"
                              : "rounded-bl-xs bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
                          } ${
                            m.failed
                              ? "border border-rose-300 opacity-70 dark:border-rose-800"
                              : ""
                          }`}
                        >
                          {/* Attachment rendering */}
                          {m.fileUrl ? (
                            isImageAttachment(m.fileName) ? (
                              <div className={m.content ? "mb-2" : ""}>
                                <a
                                  href={m.fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="relative block overflow-hidden rounded-xl border border-black/10 bg-black/5 hover:opacity-90 dark:border-white/10 dark:bg-white/5"
                                >
                                  <Image
                                    src={m.fileUrl}
                                    alt={m.fileName || "Chat photo"}
                                    width={320}
                                    height={240}
                                    unoptimized
                                    className="max-h-60 w-auto rounded-xl object-contain"
                                  />
                                </a>
                              </div>
                            ) : (
                              <div className={m.content ? "mb-2" : ""}>
                                <a
                                  href={m.fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  download={m.fileName || "document"}
                                  className={`flex items-center gap-2.5 rounded-xl p-2.5 transition-colors ${
                                    isMe
                                      ? "bg-purple-700/70 text-white hover:bg-purple-700"
                                      : "bg-zinc-200/80 text-zinc-900 hover:bg-zinc-200 dark:bg-zinc-700/60 dark:text-zinc-100 dark:hover:bg-zinc-700"
                                  }`}
                                >
                                  <FileText className="h-6 w-6 shrink-0 text-red-400" />
                                  <div className="min-w-0 flex-1 truncate text-left">
                                    <p className="truncate text-xs font-semibold">
                                      {m.fileName || "Document"}
                                    </p>
                                    <p className="text-[10px] opacity-75">
                                      {getAttachmentLabel(m.fileName)}
                                    </p>
                                  </div>
                                  <Download className="h-4 w-4 shrink-0 opacity-75" />
                                </a>
                              </div>
                            )
                          ) : m.storagePath ? (
                            <div
                              className={`flex items-center gap-2 text-xs italic ${
                                m.content ? "mb-2" : ""
                              }`}
                            >
                              <Paperclip className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">
                                {m.fileName || "Attachment"}
                              </span>
                            </div>
                          ) : null}

                          {m.content && <div>{m.content}</div>}
                        </div>

                        {/* Timestamp & Delivery State */}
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
                  })
                )}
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
                    <p className="text-xs text-zinc-400">Landlord</p>
                  </div>

                  {activeConv.listing && (
                    <div className="rounded-2xl border border-zinc-200 bg-zinc-50/50 p-3 dark:border-zinc-800 dark:bg-zinc-800/40">
                      <p className="text-[10px] font-bold tracking-wider text-zinc-400 uppercase">
                        Listing Info
                      </p>
                      <h6 className="mt-1 text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        {activeConv.listing.title}
                      </h6>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {activeConv.listing.address}
                      </p>
                      <p className="mt-1 text-xs font-bold text-purple-600 dark:text-purple-400">
                        ₱{activeConv.listing.monthlyRent.toLocaleString()}/month
                      </p>
                    </div>
                  )}

                  <div className="space-y-1 pt-2">
                    <button
                      type="button"
                      onClick={() => handleTogglePin(activeConv.id)}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      <Pin className="h-4 w-4" />
                      {pinnedConvIds.includes(activeConv.id)
                        ? "Unpin Conversation"
                        : "Pin to Top"}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteClick(activeConv)}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                      Delete Chat
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Input Form */}
            <div className="border-t border-zinc-200 p-3 dark:border-zinc-800">
              {/* Attachment Preview */}
              {selectedFile && (
                <div className="mb-2 flex items-center justify-between rounded-xl border border-purple-200 bg-purple-50/60 px-3 py-2 text-xs dark:border-purple-900/40 dark:bg-purple-950/20">
                  <div className="flex items-center gap-2 truncate">
                    {filePreviewUrl ? (
                      <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-lg border border-purple-200 dark:border-purple-800">
                        <Image
                          src={filePreviewUrl}
                          alt="Preview"
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      </div>
                    ) : (
                      <FileText className="h-5 w-5 shrink-0 text-red-500" />
                    )}
                    <div className="min-w-0 truncate">
                      <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                        {selectedFile.name}
                      </p>
                      <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveFile}
                    className="rounded-lg p-1 text-zinc-400 hover:bg-purple-100 hover:text-zinc-700 dark:hover:bg-purple-900/40 dark:hover:text-zinc-200"
                    title="Remove attachment"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
              {fileError && (
                <div className="mb-2 text-xs text-rose-600 dark:text-rose-400">
                  {fileError}
                </div>
              )}
              <form
                onSubmit={handleSendMessage}
                className="flex items-center gap-2"
              >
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
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800"
                  title="Attach photo or PDF document"
                >
                  <Paperclip className="h-4 w-4" />
                </button>
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={
                    selectedFile
                      ? "Add a caption (optional)..."
                      : "Type your message..."
                  }
                  disabled={isSending}
                  className="h-9 flex-1 rounded-full border-0 bg-zinc-100 px-4 text-xs text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:ring-2 focus:ring-purple-600/30 focus:outline-none dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-zinc-800"
                />
                <button
                  type="submit"
                  disabled={(!inputText.trim() && !selectedFile) || isSending}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-purple-600 text-white shadow-2xs transition-colors hover:bg-purple-700 disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        ) : (
          /* Empty State */
          <div className="m-auto p-8 text-center">
            {loadError ? (
              <div
                role="alert"
                className="mx-auto max-w-sm rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
              >
                <AlertCircle className="mx-auto mb-2 h-6 w-6 text-rose-600 dark:text-rose-400" />
                <p className="font-semibold">
                  Couldn&apos;t load conversations
                </p>
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  Please refresh the page to try again.
                </p>
              </div>
            ) : (
              <>
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-purple-100 text-purple-600 dark:bg-purple-950/40 dark:text-purple-400">
                  <Building className="h-7 w-7" />
                </div>
                <h3 className="mt-3 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Select a Conversation
                </h3>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Choose a chat from the left or inquire from a listing to
                  start.
                </p>
              </>
            )}
          </div>
        )}
      </div>

      {/* ── Context Menu ────────────────────────────────────────────── */}
      {contextMenu && (
        <div
          style={{ top: contextMenu.y, left: contextMenu.x }}
          className="fixed z-50 w-44 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
        >
          <button
            type="button"
            onClick={() => handleTogglePin(contextMenu.convId)}
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Pin className="h-3.5 w-3.5" />
            {pinnedConvIds.includes(contextMenu.convId)
              ? "Unpin"
              : "Pin to top"}
          </button>
          <button
            type="button"
            onClick={() => {
              const conv = conversations.find(
                (c) => c.id === contextMenu.convId,
              );
              if (conv) handleDeleteClick(conv);
            }}
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete chat
          </button>
        </div>
      )}

      {/* ── Delete Confirmation Modal ─────────────────────────────────── */}
      {deleteModalConv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-bold text-zinc-900 dark:text-zinc-100">
              Delete Chat
            </h3>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Are you sure you want to delete this chat with{" "}
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {deleteModalConv.otherParty.name}
              </span>
              ? This will remove the conversation from your inbox on this
              browser.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteModalConv(null)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-rose-700"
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
