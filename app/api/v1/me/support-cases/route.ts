import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { resolveRequestActor } from "../../../../../backend/auth/request-actor";
import { authJson, getAuthHttpConfig, hasTrustedOrigin } from "../../../../../backend/auth/http-boundary";
import { verifyCsrfToken } from "../../../../../backend/auth/cookie-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!actor.roles.includes("CUSTOMER")) return authJson({ error: "FORBIDDEN" }, 403);

  try {
    const cases = await prisma.supportCase.findMany({
      where: { createdById: actor.userId },
      take: 50,
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      select: {
        id: true, orderId: true, status: true, subject: true,
        createdAt: true, updatedAt: true, resolvedAt: true,
        order: { select: { publicCode: true, status: true, currency: true, totalMinor: true,
          merchant: { select: { displayName: true } } } },
      },
    });
    return authJson({ cases: cases.map((item) => ({
      ...item, createdAt: item.createdAt.toISOString(), updatedAt: item.updatedAt.toISOString(),
      resolvedAt: item.resolvedAt?.toISOString() ?? null,
      order: { ...item.order, totalMinor: item.order.totalMinor.toString() },
    })) });
  } catch {
    return authJson({ error: "SUPPORT_CASES_UNAVAILABLE" }, 503);
  }
}

export async function POST(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "UNTRUSTED_ORIGIN" }, 403);
  if (!verifyCsrfToken(request.cookies.get("citygo_csrf")?.value, request.headers.get("x-csrf-token"))) {
    return authJson({ error: "CSRF_INVALID" }, 403);
  }
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!actor.roles.includes("CUSTOMER")) return authJson({ error: "FORBIDDEN" }, 403);

  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_JSON" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_INPUT" }, 400);
  const input = body as Record<string, unknown>;
  const orderId = typeof input.orderId === "string" ? input.orderId.trim() : "";
  const subject = typeof input.subject === "string" ? input.subject.trim() : "";
  if (!UUID.test(orderId)) return authJson({ error: "INVALID_ORDER_ID" }, 400);
  if (subject.length < 4 || subject.length > 160 || /[\u0000-\u001f\u007f]/.test(subject)) {
    return authJson({ error: "INVALID_SUBJECT" }, 400);
  }

  try {
    const order = await prisma.order.findFirst({
      where: { id: orderId, customerId: actor.userId },
      select: { id: true },
    });
    if (!order) return authJson({ error: "ORDER_NOT_FOUND" }, 404);
    const existing = await prisma.supportCase.findFirst({
      where: { orderId, createdById: actor.userId, status: { in: ["OPEN", "IN_PROGRESS"] } },
      select: { id: true },
    });
    if (existing) return authJson({ error: "ACTIVE_CASE_EXISTS", caseId: existing.id }, 409);

    const created = await prisma.$transaction(async (tx) => {
      const supportCase = await tx.supportCase.create({
        data: { orderId, createdById: actor.userId, subject },
        select: { id: true, orderId: true, status: true, subject: true, createdAt: true },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.userId, action: "SUPPORT_CASE_CREATED",
          entityType: "SupportCase", entityId: supportCase.id,
          metadata: { orderId },
        },
      });
      return supportCase;
    });
    return authJson({ case: { ...created, createdAt: created.createdAt.toISOString() } }, 201);
  } catch {
    return authJson({ error: "SUPPORT_CASE_CREATE_UNAVAILABLE" }, 503);
  }
}
