import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { readUniqueCookie } from "../../../../../backend/auth/request-actor";
import { verifyCsrfToken } from "../../../../../backend/auth/cookie-security";
import {
  applyAuthRateLimits, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp,
} from "../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const phonePattern = /^(?:0|\\+20)1[0125][0-9]{8}$/;
const codePattern = /^CG-[A-F0-9]{10}$/;

export async function POST(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);

  const csrf = readUniqueCookie(request.headers.get("cookie"), "citygo_csrf");
  if (!verifyCsrfToken(csrf, request.headers.get("x-csrf-token"))) {
    return authJson({ error: "CSRF_VALIDATION_FAILED" }, 403);
  }

  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 4096) return authJson({ error: "INVALID_REQUEST" }, 413);

  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_REQUEST" }, 400);
  const input = body as Record<string, unknown>;
  if (Object.keys(input).some((key) => key !== "publicCode" && key !== "phone") ||
      typeof input.publicCode !== "string" || typeof input.phone !== "string") {
    return authJson({ error: "INVALID_REQUEST" }, 400);
  }

  const publicCode = input.publicCode.trim().toUpperCase();
  const phone = input.phone.replace(/[\\s()-]/g, "");
  if (!codePattern.test(publicCode) || !phonePattern.test(phone)) {
    return authJson({ error: "ORDER_NOT_FOUND" }, 404);
  }

  const ip = trustedClientIp(request);
  if (!ip) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);
  const codeKey = createHash("sha256").update(publicCode).digest("hex");
  const phoneKey = createHash("sha256").update(phone).digest("hex");
  const limits = await applyAuthRateLimits(
    ["guest-order-lookup:ip:" + ip, "guest-order-lookup:code:" + codeKey, "guest-order-lookup:phone:" + phoneKey],
    { maxAttempts: 10, windowSeconds: 60, blockSeconds: 300 },
  );
  if (!limits.allowed) {
    return authJson(
      { error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
      limits.unavailable ? 503 : 429,
      limits.retryAfterSeconds,
    );
  }

  try {
    const order = await prisma.order.findFirst({
      where: { publicCode, guestPhone: phone, customer: { isGuest: true } },
      select: {
        publicCode: true, status: true, fulfillmentType: true, currency: true,
        totalMinor: true, createdAt: true, updatedAt: true,
        merchant: { select: { displayName: true } },
        items: { select: { productName: true, quantity: true } },
        history: {
          select: { fromStatus: true, toStatus: true, note: true, createdAt: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    if (!order) return authJson({ error: "ORDER_NOT_FOUND" }, 404);
    return authJson({
      order: {
        publicCode: order.publicCode,
        status: order.status,
        fulfillmentType: order.fulfillmentType,
        currency: order.currency,
        totalMinor: order.totalMinor.toString(),
        createdAt: order.createdAt.toISOString(),
        updatedAt: order.updatedAt.toISOString(),
        merchant: order.merchant,
        items: order.items,
        history: order.history.map((entry) => ({
          ...entry, createdAt: entry.createdAt.toISOString(),
        })),
      },
    });
  } catch {
    return authJson({ error: "ORDER_LOOKUP_UNAVAILABLE" }, 503);
  }
}
