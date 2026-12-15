import { NextRequest } from "next/server";
import { prisma } from "../../../../../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../../../../../backend/auth/request-actor";
import { hasPermission } from "../../../../../../../../backend/auth/authorization";
import { verifyCsrfToken } from "../../../../../../../../backend/auth/cookie-security";
import { authJson, getAuthHttpConfig, hasTrustedOrigin } from "../../../../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function access(caseId: string, actor: { userId: string; roles: readonly string[]; mfaVerified: boolean }) {
  const item = await prisma.supportCase.findUnique({
    where: { id: caseId },
    select: { id: true, createdById: true, assignedToId: true },
  });
  if (!item) return { item: null, allowed: false };
  const customer = actor.roles.includes("CUSTOMER") && item.createdById === actor.userId;
  const support = actor.roles.includes("SUPPORT") && item.assignedToId === actor.userId;
  const admin = actor.roles.includes("OPERATIONS_ADMIN") && actor.mfaVerified && hasPermission(
    { ...actor, merchantIds: [], mfaVerified: actor.mfaVerified } as never, "support:manage"
  );
  return { item, allowed: customer || support || admin };
}

export async function GET(request: NextRequest, context: { params: Promise<{ caseId: string }> }) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  const { caseId } = await context.params;
  if (!UUID.test(caseId)) return authJson({ error: "INVALID_CASE_ID" }, 400);
  const checked = await access(caseId, actor);
  if (!checked.allowed || !checked.item) return authJson({ error: checked.item ? "FORBIDDEN" : "CASE_NOT_FOUND" }, checked.item ? 403 : 404);
  try {
    const messages = await prisma.supportCaseMessage.findMany({
      where: { caseId }, take: 200, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, body: true, createdAt: true, author: { select: { id: true, displayName: true, roles: { select: { role: { select: { code: true } } } } } } },
    });
    return authJson({ messages: messages.map((m) => ({
      id: m.id, body: m.body, createdAt: m.createdAt.toISOString(),
      author: { id: m.author.id, displayName: m.author.displayName, role: m.author.roles.some((r) => r.role.code === "SUPPORT" || r.role.code === "OPERATIONS_ADMIN") ? "SUPPORT" : "CUSTOMER" },
    })) });
  } catch { return authJson({ error: "SUPPORT_MESSAGES_UNAVAILABLE" }, 503); }
}

export async function POST(request: NextRequest, context: { params: Promise<{ caseId: string }> }) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "UNTRUSTED_ORIGIN" }, 403);
  if (!verifyCsrfToken(readUniqueCookie(request.headers.get("cookie"), "citygo_csrf"), request.headers.get("x-csrf-token"))) return authJson({ error: "CSRF_INVALID" }, 403);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  const { caseId } = await context.params;
  if (!UUID.test(caseId)) return authJson({ error: "INVALID_CASE_ID" }, 400);
  const checked = await access(caseId, actor);
  if (!checked.allowed || !checked.item) return authJson({ error: checked.item ? "FORBIDDEN" : "CASE_NOT_FOUND" }, checked.item ? 403 : 404);
  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_JSON" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return authJson({ error: "INVALID_INPUT" }, 400);
  const message = typeof (body as Record<string, unknown>).message === "string" ? ((body as Record<string, unknown>).message as string).trim() : "";
  if (message.length < 1 || message.length > 2000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(message)) return authJson({ error: "INVALID_MESSAGE" }, 400);
  try {
    const created = await prisma.$transaction(async (tx) => {
      const item = await tx.supportCase.findUnique({ where: { id: caseId }, select: { status: true, assignedToId: true } });
      if (!item) return null;
      if (item.status === "CLOSED" || item.status === "RESOLVED") return "CASE_CLOSED" as const;
      if (actor.roles.includes("SUPPORT") && item.assignedToId !== actor.userId) return "CASE_NOT_ASSIGNED" as const;
      const row = await tx.supportCaseMessage.create({
        data: { caseId, authorId: actor.userId, body: message },
        select: { id: true, body: true, createdAt: true },
      });
      if (actor.roles.includes("CUSTOMER") && item.status === "OPEN") {
        await tx.supportCase.update({ where: { id: caseId }, data: { updatedAt: new Date() } });
      }
      await tx.auditLog.create({ data: { actorId: actor.userId, action: "SUPPORT_CASE_MESSAGE_CREATED", entityType: "SupportCase", entityId: caseId, metadata: { messageId: row.id } } });
      return row;
    });
    if (!created) return authJson({ error: "CASE_NOT_FOUND" }, 404);
    if (created === "CASE_CLOSED") return authJson({ error: created }, 409);
    if (created === "CASE_NOT_ASSIGNED") return authJson({ error: created }, 403);
    return authJson({ message: { ...created, createdAt: created.createdAt.toISOString() } }, 201);
  } catch { return authJson({ error: "SUPPORT_MESSAGE_CREATE_UNAVAILABLE" }, 503); }
}
