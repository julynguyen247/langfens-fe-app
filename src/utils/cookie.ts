const TOKEN_NAME = "access_token";

/**
 * Get token from cookie (client-side read for non-HttpOnly fallback)
 */
export function getToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(
    new RegExp("(^| )" + TOKEN_NAME + "=([^;]+)")
  );
  return match ? decodeURIComponent(match[2]) : null;
}

/**
 * Decode JWT exp claim and check whether the token is expired (with a 10s skew buffer).
 * Returns true if the token is missing, malformed, or expired.
 */
export function isTokenExpired(token: string | null, skewSeconds = 10): boolean {
  if (!token) return true;
  const parts = token.split(".");
  if (parts.length !== 3) return true;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };
    if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp)) {
      return false;
    }
    return payload.exp * 1000 <= Date.now() + skewSeconds * 1000;
  } catch {
    return true;
  }
}

/**
 * Set token cookie with security flags
 * HttpOnly cannot be set from JS (server must do it), but we set the others
 */
export function setTokenCookie(token: string | null): void {
  if (typeof document === "undefined") return;
  if (token) {
    const secure = window.location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${TOKEN_NAME}=${encodeURIComponent(token)}; path=/; SameSite=Strict${secure}`;
  } else {
    removeTokenCookie();
  }
}

/**
 * Remove token cookie
 */
export function removeTokenCookie(): void {
  if (typeof document === "undefined") return;
  const secure = window.location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${TOKEN_NAME}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict${secure}`;
}
