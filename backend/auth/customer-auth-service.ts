import { Prisma, PrismaClient } from "@prisma/client";
import {
  normalizeEmail, normalizeEgyptianPhone, validateDisplayName, validatePasswordPolicy,
} from "./auth-input";
import { hashPassword, verifyPassword } from "./password-crypto";

export type RegistrationResult =
  | { ok: true; code: "VERIFICATION_REQUIRED" }
  | { ok: false; code: "INVALID_INPUT" | "AUTH_CONFIGURATION_ERROR" | "TEMPORARY_UNAVAILABLE" };

export async function registerCustomer(
  database: PrismaClient,
  input: { email?: unknown; phone?: unknown; password?: unknown; displayName?: unknown },
): Promise<RegistrationResult> {
  const email = input.email === undefined || input.email === null || input.email === ""
    ? null : normalizeEmail(input.email);
  const phone = input.phone === undefined || input.phone === null || input.phone === ""
    ? null : normalizeEgyptianPhone(input.phone);
  const name = validateDisplayName(input.displayName);
  const password = validatePasswordPolicy(input.password);

  if ((email && !email.valid) || (phone && !phone.valid) ||
      (!email && !phone) || !name.valid || !password.valid) {
    return { ok: false, code: "INVALID_INPUT" };
  }

  const normalizedEmail = email?.valid ? email.value : null;
  const normalizedPhone = phone?.valid ? phone.value : null;
  let passwordHash: string;
  try {
    passwordHash = await hashPassword(password.value);
  } catch {
    return { ok: false, code: "INVALID_INPUT" };
  }

  try {
    return await database.$transaction(async (tx) => {
      const orConditions: Prisma.UserWhereInput[] = [];
      if (normalizedEmail) orConditions.push({ email: normalizedEmail });
      if (normalizedPhone) orConditions.push({ phone: normalizedPhone });

      const existing = await tx.user.findFirst({
        where: { OR: orConditions },
        select: { id: true },
      });
      // Do not disclose whether an email address or phone is already registered.
      if (existing) return { ok: true as const, code: "VERIFICATION_REQUIRED" as const };

      const customerRole = await tx.role.findUnique({
        where: { code: "CUSTOMER" },
        select: { id: true },
      });
      if (!customerRole) return { ok: false as const, code: "AUTH_CONFIGURATION_ERROR" as const };

      const user = await tx.user.create({
        data: {
          email: normalizedEmail,
          phone: normalizedPhone,
          passwordHash,
          displayName: name.value,
          status: "PENDING",
          customer: { create: {} },
          roles: { create: { role: { connect: { id: customerRole.id } } } },
        },
        select: { id: true },
      });
      await tx.auditLog.create({
        data: {
          action: "CUSTOMER_REGISTRATION_REQUESTED",
          entityType: "User",
          entityId: user.id,
          metadata: { verificationRequired: true },
        },
      });
      return { ok: true as const, code: "VERIFICATION_REQUIRED" as const };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: true, code: "VERIFICATION_REQUIRED" };
    }
    return { ok: false, code: "TEMPORARY_UNAVAILABLE" };
  }
}

export type CredentialResult =
  | { ok: true; userId: string }
  | { ok: false; code: "INVALID_CREDENTIALS" | "TEMPORARY_UNAVAILABLE" };

export async function verifyCredentials(
  database: PrismaClient,
  input: { identifier?: unknown; password?: unknown },
): Promise<CredentialResult> {
  const rawIdentifier = typeof input.identifier === "string" ? input.identifier.trim() : "";
  const normalized = rawIdentifier.includes("@")
    ? normalizeEmail(rawIdentifier)
    : normalizeEgyptianPhone(rawIdentifier);
  const password = typeof input.password === "string" &&
    input.password.length > 0 && input.password.length <= 128
    ? input.password : "";

  if (!normalized.valid || !password) {
    // Still perform a KDF operation to reduce obvious timing differences.
    await verifyPassword(password, null);
    return { ok: false, code: "INVALID_CREDENTIALS" };
  }

  try {
    const user = await database.user.findFirst({
      where: rawIdentifier.includes("@")
        ? { email: normalized.value }
        : { phone: normalized.value },
      select: { id: true, passwordHash: true, status: true },
    });
    const passwordMatches = await verifyPassword(password, user?.passwordHash ?? null);
    if (!user || user.status !== "ACTIVE" || !user.passwordHash || !passwordMatches) {
      return { ok: false, code: "INVALID_CREDENTIALS" };
    }
    return { ok: true, userId: user.id };
  } catch {
    return { ok: false, code: "TEMPORARY_UNAVAILABLE" };
  }
}
