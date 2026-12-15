import { NextRequest } from "next/server";
import { prisma } from "../../../../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../../../../backend/auth/request-actor";
import { hasPermission } from "../../../../../../../backend/auth/authorization";
import { verifyCsrfToken } from "../../../../../../../backend/auth/cookie-security";
import { authJson, getAuthHttpConfig, hasTrustedOrigin } from "../../../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest, context: { params: Promise<{ merchantId: string }> }) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);
  const csrf = readUniqueCookie(request.headers.get("cookie"), "citygo_csrf");
  if (!verifyCsrfToken(csrf, request.headers.get("x-csrf-token"))) return authJson({ error: "CSRF_VALIDATION_FAILED" }, 403);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!actor.roles.includes("OPERATIONS_ADMIN") || !hasPermission(actor, "merchant:approve")) {
    return authJson({ error: actor.roles.includes("OPERATIONS_ADMIN") ? "MFA_REQUIRED" : "FORBIDDEN" }, 403);
  }
  const { merchantId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(merchantId)) {
    return authJson({ error: "INVALID_MERCHANT_ID" }, 400);
  }
  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_REQUEST" }, 400);
  const input = body as Record<string, unknown>;
  const decision = input.decision;
  const reason = typeof input.reason === "string" ? input.reason.trim().slice(0, 500) : "";
  if (decision !== "APPROVE" && decision !== "REJECT") return authJson({ error: "INVALID_DECISION" }, 400);
  if (decision === "REJECT" && reason.length < 5) return authJson({ error: "REJECTION_REASON_REQUIRED" }, 400);

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.merchant.findUnique({
        where: { id: merchantId },
        select: { id: true, status: true, displayName: true },
      });
      if (!existing || existing.status !== "UNDER_REVIEW") return null;
      if (decision === "APPROVE") {
        const ownerRole = await tx.role.findUnique({ where: { code: "MERCHANT_OWNER" }, select: { id: true } });
        if (!ownerRole) throw new Error("MERCHANT_OWNER_ROLE_NOT_SEEDED");
        await tx.userRole.createMany({
          data: [{
            userId: (await tx.merchantMember.findFirstOrThrow({
              where: { merchantId, memberRole: "OWNER" }, select: { userId: true },
            })).userId,
            roleId: ownerRole.id,
          }],
          skipDuplicates: true,
        });
      }
      const updated = await tx.merchant.update({
        where: { id: merchantId },
        data: { status: decision === "APPROVE" ? "ACTIVE" : "REJECTED" },
        select: { id: true, displayName: true, status: true, updatedAt: true },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.userId,
          action: decision === "APPROVE" ? "MERCHANT_APPLICATION_APPROVED" : "MERCHANT_APPLICATION_REJECTED",
          entityType: "MERCHANT", entityId: merchantId,
          metadata: { previousStatus: "UNDER_REVIEW", status: updated.status, reason: reason || null },
        },
      });
      return updated;
    });
    if (!result) return authJson({ error: "APPLICATION_NOT_PENDING" }, 409);
    return authJson({ ok: true, merchant: { ...result, updatedAt: result.updatedAt.toISOString() } });
  } catch {
    return authJson({ error: "MERCHANT_REVIEW_UNAVAILABLE" }, 503);
  }
}
