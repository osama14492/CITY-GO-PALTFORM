import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { readUniqueCookie } from "../../../../../backend/auth/request-actor";
import { verifyCsrfToken } from "../../../../../backend/auth/cookie-security";
import {
  applyAuthRateLimits, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp,
} from "../../../../../backend/auth/http-boundary";
import {
  guestOrderLookupRateLimitScopes, normalizeGuestOrderCode, normalizeGuestOrderPhone, parseGuestOrderLookupBody, toGuestOrderTrackingDto,
} from "../../../../../backend/orders/guest-order-lookup-policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);

  const csrf = readUniqueCookie(request.headers.get("cookie"), "citygo_csrf");
  if (!verifyCsrfToken(csrf, request.headers.get("x-csrf-token"))) {
    return authJson({ error: "CSRF_VALIDATION_FAILED" }, 403);
  }

  const parsedBody = await parseGuestOrderLookupBody(request.body, 4096);
  if (!parsedBody.ok) {
    return authJson({ error: "INVALID_REQUEST" }, parsedBody.reason === "TOO_LARGE" ? 413 : 400);
  }

  const publicCode = normalizeGuestOrderCode(parsedBody.value.publicCode);
  const phone = normalizeGuestOrderPhone(parsedBody.value.phone);
  if (!publicCode || !phone) return authJson({ error: "ORDER_NOT_FOUND" }, 404);

  const ip = trustedClientIp(request);
  if (!ip) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);
  let limits;
  try {
    limits = await applyAuthRateLimits(
      guestOrderLookupRateLimitScopes(ip, publicCode, phone),
      { maxAttempts: 10, windowSeconds: 60, blockSeconds: 300 },
    );
  } catch {
    return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);
  }
  if (!limits.allowed) {
    return authJson(
      { error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
      limits.unavailable ? 503 : 429,
      limits.retryAfterSeconds,
    );
  }

  try {
    const order = await prisma.order.findFirst({
      where: { publicCode, guestPhone: phone, customer: { is: { isGuest: true } } },
      select: {
        publicCode: true, status: true, fulfillmentType: true, currency: true,
        totalMinor: true, createdAt: true, updatedAt: true,
        merchant: { select: { displayName: true } },
        items: { select: { productName: true, quantity: true } },
        history: {
          select: { fromStatus: true, toStatus: true, createdAt: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    if (!order) return authJson({ error: "ORDER_NOT_FOUND" }, 404);
    return authJson({ order: toGuestOrderTrackingDto(order) });
  } catch {
    return authJson({ error: "ORDER_LOOKUP_UNAVAILABLE" }, 503);
  }
}
