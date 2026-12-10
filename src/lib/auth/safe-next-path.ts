const PROFILE_SETUP_PREFIXES = ["/renter/profile-setup", "/profile-setup"];

/**
 * Returns `next` when it is a safe, relative in-app path (single leading `/`,
 * no protocol-relative `//`, and not a redirect loop back into profile setup),
 * otherwise returns `fallback`.
 */
export function resolveSafeNextPath(
  next: string | string[] | null | undefined,
  fallback: string,
): string {
  const candidate = Array.isArray(next) ? next[0] : next;
  if (!candidate) return fallback;

  const trimmed = candidate.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\")
  ) {
    return fallback;
  }

  const pathname = trimmed.split(/[?#]/)[0] ?? "";
  if (
    PROFILE_SETUP_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  ) {
    return fallback;
  }

  return trimmed;
}

/**
 * Appends `?next=<encoded>` to `basePath` when `next` is a safe in-app path.
 */
export function appendNextParam(
  basePath: string,
  next: string | null | undefined,
): string {
  const safe = resolveSafeNextPath(next, "");
  if (!safe) return basePath;
  const separator = basePath.includes("?") ? "&" : "?";
  return `${basePath}${separator}next=${encodeURIComponent(safe)}`;
}
