// Where to send someone after they sign in. Only same-site, non-auth pages are allowed,
// so a crafted link cannot bounce a user to another site.
export const safeCallbackPath = (raw: string | null | undefined): string => {
  if (!raw || typeof window === "undefined") return "/";
  try {
    const url = new URL(raw, window.location.origin);
    if (url.origin !== window.location.origin) return "/";
    if (url.pathname.startsWith("/auth/")) return "/";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
};

export const callbackFromLocation = (): string => {
  if (typeof window === "undefined") return "/";
  return safeCallbackPath(new URLSearchParams(window.location.search).get("callbackUrl"));
};

export const loginUrlFor = (path?: string): string => {
  const target =
    path ?? (typeof window === "undefined" ? "/" : `${window.location.pathname}${window.location.search}`);
  return `/auth/login?callbackUrl=${encodeURIComponent(target)}`;
};
