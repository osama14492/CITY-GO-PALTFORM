import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { revokeRefreshFamily } from "../../../../../backend/auth/session-service";
import { clearSessionCookies, verifyCsrfToken } from "../../../../../backend/auth/cookie-security";
import { readUniqueCookie } from "../../../../../backend/auth/request-actor";
import { appendCookies, authJson, getAuthHttpConfig, hasTrustedOrigin } from "../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);

  const csrfCookie = readUniqueCookie(request.headers.get("cookie"), "citygo_csrf");
  if (!verifyCsrfToken(csrfCookie, request.headers.get("x-csrf-token"))) {
    return authJson({ error: "CSRF_VALIDATION_FAILED" }, 403);
  }

  const refreshToken = readUniqueCookie(request.headers.get("cookie"), "citygo_refresh");
  const result = await revokeRefreshFamily(prisma, refreshToken);
  if (!result.ok) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);

  return appendCookies(authJson({ ok: true }, 200), clearSessionCookies());
}
