/**
 * Local storage persistence for client-only UI preferences (S3-05.2, #116).
 *
 * Keeps only per-browser UI lists:
 * - Pinned conversation IDs (Pin to top)
 * - Deleted conversation IDs (Delete chat / hide from inbox)
 *
 * All conversation and message data comes strictly from the database.
 */

const PINNED_STORAGE_PREFIX = "boardinghub_pinned_";
const DELETED_STORAGE_PREFIX = "boardinghub_deleted_";

export function loadStoredPinnedIds(userId: string): string[] {
  if (typeof window === "undefined" || !userId) return [];
  try {
    const raw = localStorage.getItem(`${PINNED_STORAGE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredPinnedIds(userId: string, ids: string[]): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    localStorage.setItem(
      `${PINNED_STORAGE_PREFIX}${userId}`,
      JSON.stringify(ids),
    );
  } catch (err) {
    console.warn("Failed to save pinned conversation IDs:", err);
  }
}

export function loadStoredDeletedIds(userId: string): string[] {
  if (typeof window === "undefined" || !userId) return [];
  try {
    const raw = localStorage.getItem(`${DELETED_STORAGE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredDeletedIds(userId: string, ids: string[]): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    localStorage.setItem(
      `${DELETED_STORAGE_PREFIX}${userId}`,
      JSON.stringify(ids),
    );
  } catch (err) {
    console.warn("Failed to save deleted conversation IDs:", err);
  }
}
