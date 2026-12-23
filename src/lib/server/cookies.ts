import type { Cookies } from "@sveltejs/kit";
import { dev } from "$app/env";
import { COOKIE_SECURE } from "$app/env/private";

export const ACCESS_TOKEN_COOKIE = "access_token";
export const REFRESH_TOKEN_COOKIE = "refresh_token";

const COOKIE_BASE_OPTIONS = {
  path: "/",
  httpOnly: true,
  sameSite: "lax",
} as const;

type HeadersWithSetCookie = Headers & {
  getSetCookie?: () => string[];
};

export function isCookieSecure(): boolean {
  return !dev && COOKIE_SECURE;
}

export function setAccessTokenCookie(
  cookies: Cookies,
  token: string,
  maxAge = 900,
): void {
  cookies.set(ACCESS_TOKEN_COOKIE, token, {
    ...COOKIE_BASE_OPTIONS,
    secure: isCookieSecure(),
    maxAge,
  });
}

export function setRefreshTokenCookie(
  cookies: Cookies,
  token: string,
  maxAge = 604800,
): void {
  cookies.set(REFRESH_TOKEN_COOKIE, token, {
    ...COOKIE_BASE_OPTIONS,
    secure: isCookieSecure(),
    maxAge,
  });
}

export function clearAuthCookies(cookies: Cookies): void {
  cookies.delete(ACCESS_TOKEN_COOKIE, { path: "/" });
  cookies.delete(REFRESH_TOKEN_COOKIE, { path: "/" });
}

export function extractRefreshTokenFromSetCookie(
  headers: Headers,
): { token: string; maxAge?: number } | null {
  const headersWithSetCookie = headers as HeadersWithSetCookie;
  const setCookieHeaders =
    typeof headersWithSetCookie.getSetCookie === "function"
      ? headersWithSetCookie.getSetCookie()
      : splitSetCookieHeader(headers.get("set-cookie"));

  for (const setCookieHeader of setCookieHeaders) {
    const segments = setCookieHeader.split(";");
    const cookiePair = segments[0] ?? "";
    const attributes = segments.slice(1);
    const separatorIndex = cookiePair.indexOf("=");

    if (separatorIndex === -1) {
      continue;
    }

    const name = cookiePair.slice(0, separatorIndex).trim();
    if (name !== REFRESH_TOKEN_COOKIE) {
      continue;
    }

    const token = cookiePair.slice(separatorIndex + 1).trim();
    if (!token) {
      continue;
    }

    let maxAge: number | undefined;
    for (const attribute of attributes) {
      const attributeIndex = attribute.indexOf("=");
      if (attributeIndex === -1) {
        continue;
      }

      const attributeName = attribute
        .slice(0, attributeIndex)
        .trim()
        .toLowerCase();
      if (attributeName !== "max-age") {
        continue;
      }

      const attributeValue = Number(attribute.slice(attributeIndex + 1).trim());
      if (Number.isInteger(attributeValue)) {
        maxAge = attributeValue;
      }
    }

    return maxAge === undefined ? { token } : { token, maxAge };
  }

  return null;
}

function splitSetCookieHeader(header: string | null): string[] {
  if (!header) {
    return [];
  }

  // Split only on commas that start a new `name=value` cookie, so `Expires=Wed, 21 Oct ...` is preserved.
  return header
    .split(/,(?=\s*[!#$%&'*+\-.^_`|~0-9A-Za-z]+=)/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}
