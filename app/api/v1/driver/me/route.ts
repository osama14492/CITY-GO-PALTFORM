import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { resolveRequestActor } from "../../../../../backend/auth/request-actor";
import { getAuthHttpConfig, authJson } from "../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!actor.roles.includes("DRIVER") || !actor.driverProfileId) {
    return authJson({ error: "DRIVER_PROFILE_NOT_FOUND" }, 403);
  }

  try {
    const driver = await prisma.driverProfile.findUnique({
      where: { id: actor.driverProfileId },
      select: { id: true, status: true, createdAt: true, user: { select: { displayName: true, phone: true } } },
    });
    if (!driver) return authJson({ error: "DRIVER_PROFILE_NOT_FOUND" }, 404);
    return authJson({
      driver: {
        id: driver.id,
        status: driver.status,
        displayName: driver.user.displayName,
        phone: driver.user.phone,
        createdAt: driver.createdAt.toISOString(),
      },
    });
  } catch {
    return authJson({ error: "DRIVER_WORKSPACE_UNAVAILABLE" }, 503);
  }
}
