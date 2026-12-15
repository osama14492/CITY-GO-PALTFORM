import { NextRequest } from "next/server";
import { prisma } from "../../../../../../lib/db/prisma";
import { resolveRequestActor } from "../../../../../../backend/auth/request-actor";
import { hasPermission } from "../../../../../../backend/auth/authorization";
import { authJson, getAuthHttpConfig } from "../../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!actor.roles.includes("OPERATIONS_ADMIN") || !hasPermission(actor, "merchant:approve")) {
    return authJson({ error: actor.roles.includes("OPERATIONS_ADMIN") ? "MFA_REQUIRED" : "FORBIDDEN" }, 403);
  }
  try {
    const applications = await prisma.merchant.findMany({
      where: { status: "UNDER_REVIEW" },
      take: 100,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true, legalName: true, displayName: true, phone: true, createdAt: true,
        members: {
          where: { memberRole: "OWNER" },
          take: 1,
          select: { user: { select: { id: true, displayName: true, email: true } } },
        },
      },
    });
    return authJson({ applications: applications.map((item) => ({
      id: item.id, legalName: item.legalName, displayName: item.displayName, phone: item.phone,
      createdAt: item.createdAt.toISOString(),
      owner: item.members[0]?.user ?? null,
    })) });
  } catch {
    return authJson({ error: "MERCHANT_APPLICATIONS_UNAVAILABLE" }, 503);
  }
}
