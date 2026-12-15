import { timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "../../../../../lib/db/prisma";
import { normalizeEmail } from "../../../../../backend/auth/auth-input";
import { issueVerificationChallenge } from "../../../../../backend/auth/verification-service";
import { sendSecurityEmail } from "../../../../../backend/auth/email-delivery";
import { applyAuthRateLimits, authJson, getAuthHttpConfig, hasTrustedOrigin, trustedClientIp } from "../../../../../backend/auth/http-boundary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function validBootstrapSecret(candidate: string | null, expected: string | undefined): boolean {
  if (!candidate || !expected || Buffer.byteLength(expected, "utf8") < 32) return false;
  const supplied = Buffer.from(candidate, "utf8");
  const configured = Buffer.from(expected, "utf8");
  return supplied.length === configured.length && timingSafeEqual(supplied, configured);
}

/**
 * One-time bootstrap for the explicitly configured first administrator.
 * Set CITYGO_ADMIN_EMAIL and a random CITYGO_ADMIN_BOOTSTRAP_TOKEN in Railway
 * only for the bootstrap window, then remove the token immediately.
 */
export async function POST(request: NextRequest) {
  const config = getAuthHttpConfig();
  if (!config) return authJson({ error: "AUTH_NOT_CONFIGURED" }, 503);
  if (!hasTrustedOrigin(request, config.allowedOrigins)) return authJson({ error: "FORBIDDEN" }, 403);
  const ip = trustedClientIp(request);
  if (!ip) return authJson({ error: "TEMPORARY_UNAVAILABLE" }, 503);
  const limits = await applyAuthRateLimits(["auth:first-admin-bootstrap:ip:" + ip], { maxAttempts: 3, windowSeconds: 3600, blockSeconds: 3600 });
  if (!limits.allowed) return authJson({ error: limits.unavailable ? "TEMPORARY_UNAVAILABLE" : "RATE_LIMITED" }, limits.unavailable ? 503 : 429, limits.retryAfterSeconds);

  if (!validBootstrapSecret(request.headers.get("x-citygo-bootstrap-token"), process.env.CITYGO_ADMIN_BOOTSTRAP_TOKEN)) {
    return authJson({ error: "FORBIDDEN" }, 403);
  }
  const email = normalizeEmail(process.env.CITYGO_ADMIN_EMAIL);
  if (!email.valid) return authJson({ error: "BOOTSTRAP_NOT_CONFIGURED" }, 503);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const existingAdmin = await tx.userRole.findFirst({
        where: { role: { code: "OPERATIONS_ADMIN" } },
        select: { userId: true },
      });
      if (existingAdmin) return null;

      const existingUser = await tx.user.findUnique({ where: { email: email.value }, select: { id: true } });
      if (existingUser) return null;

      const roles = await tx.role.findMany({
        where: { code: { in: ["OPERATIONS_ADMIN", "FINANCE_ADMIN"] } },
        select: { id: true, code: true },
      });
      if (roles.length !== 2) throw new Error("ADMIN_ROLES_NOT_SEEDED");

      const user = await tx.user.create({
        data: {
          email: email.value,
          displayName: "CITY GO Administrator",
          passwordHash: null,
          status: "PENDING",
          roles: { create: roles.map((role) => ({ role: { connect: { id: role.id } } })) },
        },
        select: { id: true, email: true },
      });
      await tx.auditLog.create({
        data: {
          action: "FIRST_ADMIN_BOOTSTRAPPED",
          entityType: "User",
          entityId: user.id,
          metadata: { emailVerificationRequired: true, mfaRequired: true },
        },
      });
      return user;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (!created) return authJson({ error: "BOOTSTRAP_ALREADY_USED" }, 409);
    const challenge = await issueVerificationChallenge(prisma, { userId: created.id, channel: "EMAIL" });
    if (challenge.ok) {
      try {
        await sendSecurityEmail({ to: challenge.destination, kind: "verification", token: challenge.token, expiresAt: challenge.expiresAt });
      } catch {
        // Account remains PENDING; use the rate-limited verification request endpoint after mail is configured.
      }
    }
    return authJson({ ok: true, message: "Administrator created in PENDING state. Verify the configured email, set a password through recovery, and enroll MFA." }, 201);
  } catch {
    return authJson({ error: "BOOTSTRAP_TEMPORARILY_UNAVAILABLE" }, 503);
  }
}
