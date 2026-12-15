import { NextRequest } from "next/server";
import { prisma } from "../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../backend/auth/request-actor";
import { hasPermission } from "../../../../backend/auth/authorization";
import { parseProfilePatch } from "../../../../backend/profile/profile-input";
import { verifyCsrfToken } from "../../../../backend/auth/cookie-security";
import {
  applyAuthRateLimits, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp,
} from "../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);

  try {
    const user = await prisma.user.findUnique({
      where: { id: actor.userId },
      select: {
        id: true, displayName: true, email: true, phone: true, status: true, createdAt: true,
        emailVerifiedAt: true, phoneVerifiedAt: true,
        roles: { select: { role: { select: { code: true } } } },
        merchantMemberships: {
          where: { merchant: { status: "ACTIVE" } },
          select: { merchantId: true, memberRole: true, merchant: { select: { displayName: true } } },
        },
        driver: { select: { id: true, status: true } },
        mfaCredential: { select: { enabledAt: true } },
      },
    });
    if (!user) return authJson({ error: "UNAUTHENTICATED" }, 401);
    return authJson({
      user: {
        id: user.id,
        displayName: user.displayName,
        email: user.email,
        phone: user.phone,
        status: user.status,
        createdAt: user.createdAt.toISOString(),
        emailVerified: Boolean(user.emailVerifiedAt),
        phoneVerified: Boolean(user.phoneVerifiedAt),
        roles: user.roles.map((entry) => entry.role.code),
        merchants: user.merchantMemberships.map((membership) => ({
          id: membership.merchantId,
          name: membership.merchant.displayName,
          memberRole: membership.memberRole,
        })),
        driver: user.driver ? { id: user.driver.id, status: user.driver.status } : null,
        mfaEnabled: Boolean(user.mfaCredential?.enabledAt),
      },
    });
  } catch {
    return authJson({ error: "PROFILE_TEMPORARILY_UNAVAILABLE" }, 503);
  }
}

export async function PATCH(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);
  const csrf = readUniqueCookie(request.headers.get("cookie"), "citygo_csrf");
  if (!verifyCsrfToken(csrf, request.headers.get("x-csrf-token"))) {
    return authJson({ error: "CSRF_VALIDATION_FAILED" }, 403);
  }
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!hasPermission(actor, "profile:write:self")) return authJson({ error: "FORBIDDEN" }, 403);

  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 8_192) return authJson({ error: "INVALID_REQUEST" }, 413);
  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  const parsed = parseProfilePatch(body);
  if (!parsed.valid) return authJson({ error: parsed.reason }, 400);

  const ip = trustedClientIp(request);
  if (!ip) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);
  const limits = await applyAuthRateLimits(
    ["profile:update:ip:" + ip, "profile:update:user:" + actor.userId],
    { maxAttempts: 10, windowSeconds: 900, blockSeconds: 900 },
  );
  if (!limits.allowed) {
    return authJson({ error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
      limits.unavailable ? 503 : 429, limits.retryAfterSeconds);
  }

  try {
    const user = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: actor.userId },
        data: { displayName: parsed.value.displayName },
        select: { id: true, displayName: true, email: true, phone: true },
      });
      await tx.auditLog.create({
        data: { actorId: actor.userId, action: "PROFILE_DISPLAY_NAME_UPDATED", entityType: "User", entityId: actor.userId },
      });
      return updated;
    });
    return authJson({ ok: true, user });
  } catch {
    return authJson({ error: "PROFILE_TEMPORARILY_UNAVAILABLE" }, 503);
  }
}
