import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../../backend/auth/request-actor";
import { verifyCsrfToken } from "../../../../../backend/auth/cookie-security";
import { applyAuthRateLimits, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp } from "../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().replace(/\\s+/g, " ").slice(0, max) : "";
}

export async function POST(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);
  const csrf = readUniqueCookie(request.headers.get("cookie"), "citygo_csrf");
  if (!verifyCsrfToken(csrf, request.headers.get("x-csrf-token"))) return authJson({ error: "CSRF_VALIDATION_FAILED" }, 403);

  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  const ip = trustedClientIp(request);
  if (!ip) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);

  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 8_192) return authJson({ error: "INVALID_REQUEST" }, 413);
  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_REQUEST" }, 400);
  const input = body as Record<string, unknown>;
  const legalName = clean(input.legalName, 160);
  const displayName = clean(input.displayName, 100);
  const phone = clean(input.phone, 24);
  if (legalName.length < 2 || displayName.length < 2 || (phone && !/^\\+?[0-9 ()-]{7,24}$/.test(phone))) {
    return authJson({ error: "INVALID_INPUT" }, 400);
  }

  const limits = await applyAuthRateLimits(
    ["merchant:apply:ip:" + ip, "merchant:apply:user:" + actor.userId],
    { maxAttempts: 3, windowSeconds: 3600, blockSeconds: 3600 },
  );
  if (!limits.allowed) return authJson(
    { error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
    limits.unavailable ? 503 : 429, limits.retryAfterSeconds,
  );

  try {
    const user = await prisma.user.findUnique({
      where: { id: actor.userId },
      select: { id: true, status: true, emailVerifiedAt: true },
    });
    if (!user || user.status !== "ACTIVE") return authJson({ error: "UNAUTHENTICATED" }, 401);
    if (!user.emailVerifiedAt) return authJson({ error: "EMAIL_VERIFICATION_REQUIRED" }, 403);

    const pending = await prisma.merchantMember.findFirst({
      where: { userId: actor.userId, merchant: { status: { in: ["DRAFT", "UNDER_REVIEW"] } } },
      select: { merchantId: true },
    });
    if (pending) return authJson({ error: "APPLICATION_ALREADY_PENDING" }, 409);

    const suffix = randomUUID().replace(/-/g, "").slice(0, 10);
    const slugBase = displayName.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 36) || "merchant";
    const merchant = await prisma.$transaction(async (tx) => {
      const created = await tx.merchant.create({
        data: {
          legalName, displayName, phone: phone || null,
          slug: slugBase + "-" + suffix,
          status: "UNDER_REVIEW",
          members: { create: { userId: actor.userId, memberRole: "OWNER" } },
        },
        select: { id: true, displayName: true, status: true, createdAt: true },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.userId, action: "MERCHANT_APPLICATION_SUBMITTED",
          entityType: "MERCHANT", entityId: created.id,
          metadata: { status: created.status },
        },
      });
      return created;
    });
    return authJson({ ok: true, application: { ...merchant, createdAt: merchant.createdAt.toISOString() } }, 201);
  } catch {
    return authJson({ error: "MERCHANT_APPLICATION_UNAVAILABLE" }, 503);
  }
}
