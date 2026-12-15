import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { resolveRequestActor, readUniqueCookie } from "../../../../../backend/auth/request-actor";
import { hasPermission } from "../../../../../backend/auth/authorization";
import { parseAddressInput } from "../../../../../backend/profile/profile-input";
import { verifyCsrfToken } from "../../../../../backend/auth/cookie-security";
import {
  applyAuthRateLimits, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp,
} from "../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function addressView(address: {
  id: string; label: string | null; recipient: string; phone: string; addressLine: string;
  area: string; city: string; instructions: string | null; latitude: { toString(): string } | null;
  longitude: { toString(): string } | null; createdAt: Date;
}) {
  return {
    id: address.id, label: address.label, recipient: address.recipient, phone: address.phone,
    addressLine: address.addressLine, area: address.area, city: address.city,
    instructions: address.instructions, latitude: address.latitude?.toString() ?? null,
    longitude: address.longitude?.toString() ?? null, createdAt: address.createdAt.toISOString(),
  };
}

export async function GET(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!actor.roles.includes("CUSTOMER")) return authJson({ error: "FORBIDDEN" }, 403);
  try {
    const addresses = await prisma.address.findMany({
      where: { userId: actor.userId },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: {
        id: true, label: true, recipient: true, phone: true, addressLine: true,
        area: true, city: true, instructions: true, latitude: true, longitude: true, createdAt: true,
      },
    });
    return authJson({ data: addresses.map(addressView) });
  } catch {
    return authJson({ error: "ADDRESS_TEMPORARILY_UNAVAILABLE" }, 503);
  }
}

export async function POST(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);
  const csrf = readUniqueCookie(request.headers.get("cookie"), "citygo_csrf");
  if (!verifyCsrfToken(csrf, request.headers.get("x-csrf-token"))) {
    return authJson({ error: "CSRF_VALIDATION_FAILED" }, 403);
  }
  const actor = await resolveRequestActor(request, prisma, config.accessSecret);
  if (!actor) return authJson({ error: "UNAUTHENTICATED" }, 401);
  if (!hasPermission(actor, "address:write:self")) return authJson({ error: "FORBIDDEN" }, 403);

  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 16_384) return authJson({ error: "INVALID_REQUEST" }, 413);
  let body: unknown;
  try { body = await request.json(); } catch { return authJson({ error: "INVALID_REQUEST" }, 400); }
  const parsed = parseAddressInput(body);
  if (!parsed.valid) return authJson({ error: parsed.reason }, 400);

  const ip = trustedClientIp(request);
  if (!ip) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);
  const limits = await applyAuthRateLimits(
    ["address:create:ip:" + ip, "address:create:user:" + actor.userId],
    { maxAttempts: 20, windowSeconds: 900, blockSeconds: 900 },
  );
  if (!limits.allowed) {
    return authJson({ error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" },
      limits.unavailable ? 503 : 429, limits.retryAfterSeconds);
  }

  try {
    const address = await prisma.$transaction(async (tx) => {
      const created = await tx.address.create({
        data: {
          userId: actor.userId,
          recipient: parsed.value.recipient!,
          phone: parsed.value.phone!,
          addressLine: parsed.value.addressLine!,
          area: parsed.value.area!,
          city: parsed.value.city ?? "Hurghada",
          label: parsed.value.label ?? null,
          instructions: parsed.value.instructions ?? null,
          latitude: parsed.value.latitude ?? null,
          longitude: parsed.value.longitude ?? null,
        },
        select: {
          id: true, label: true, recipient: true, phone: true, addressLine: true,
          area: true, city: true, instructions: true, latitude: true, longitude: true, createdAt: true,
        },
      });
      await tx.auditLog.create({
        data: { actorId: actor.userId, action: "CUSTOMER_ADDRESS_CREATED", entityType: "Address", entityId: created.id },
      });
      return created;
    });
    return authJson({ ok: true, address: addressView(address) }, 201);
  } catch {
    return authJson({ error: "ADDRESS_TEMPORARILY_UNAVAILABLE" }, 503);
  }
}
