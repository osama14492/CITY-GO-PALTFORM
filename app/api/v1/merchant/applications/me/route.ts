import { NextRequest } from "next/server";
import { prisma } from "../../../../../../lib/db/prisma";
import { resolveRequestActor } from "../../../../../../backend/auth/request-actor";
import { authJson, getAuthHttpConfig } from "../../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);

  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);

  try {
    const memberships = await prisma.merchantMember.findMany({
      where: { userId: actor.userId },
      orderBy: [{ createdAt: "desc" }, { merchantId: "asc" }],
      take: 50,
      select: {
        memberRole: true,
        createdAt: true,
        merchant: {
          select: {
            id: true,
            legalName: true,
            displayName: true,
            status: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    return authJson({
      applications: memberships.map(({ memberRole, createdAt, merchant }) => ({
        id: merchant.id,
        legalName: merchant.legalName,
        displayName: merchant.displayName,
        status: merchant.status,
        memberRole,
        submittedAt: createdAt.toISOString(),
        updatedAt: merchant.updatedAt.toISOString(),
      })),
    });
  } catch {
    return authJson({ error: "MERCHANT_APPLICATIONS_UNAVAILABLE" }, 503);
  }
}
