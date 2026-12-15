import { APP_ROLES, type AppRole, type AuthenticatedActor } from "./authorization";
import { verifyAccessToken } from "./access-token";

const ACCESS_COOKIE_NAME = "citygo_access";

export function readUniqueCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader || !name || /[=;\s]/.test(name)) return null;
  const matches = cookieHeader.split(";").map((part) => part.trim()).filter((part) => part.startsWith(name + "="));
  if (matches.length !== 1) return null;
  const raw = matches[0].slice(name.length + 1);
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

export interface RequestActorDatabase {
  user: {
    findUnique(args: unknown): Promise<{
      id: string;
      status: string;
      roles: Array<{ role: { code: string } }>;
      merchantMemberships: Array<{ merchantId: string; merchant: { status: string } }>;
      driver: { id: string; status: string } | null;
    } | null>;
  };
}

/**
 * Resolves identity from a signed HttpOnly cookie, then reloads all roles and
 * tenant relationships from the database. No role, merchant, driver or MFA
 * claims are trusted from the browser token.
 */
export async function resolveRequestActor(
  request: { headers: { get(name: string): string | null } },
  database: RequestActorDatabase,
  secret: string,
  now: Date = new Date(),
): Promise<AuthenticatedActor | null> {
  const rawToken = readUniqueCookie(request.headers.get("cookie"), ACCESS_COOKIE_NAME);
  const claims = verifyAccessToken(rawToken, secret, { now });
  if (!claims) return null;

  try {
    const user = await database.user.findUnique({
      where: { id: claims.sub },
      select: {
        id: true,
        status: true,
        roles: { select: { role: { select: { code: true } } } },
        merchantMemberships: {
          select: { merchantId: true, merchant: { select: { status: true } } },
        },
        driver: { select: { id: true, status: true } },
      },
    });
    if (!user || user.id !== claims.sub || user.status !== "ACTIVE") return null;

    const roleCodes = user.roles.map((entry) => entry.role.code);
    const allowedRoles = new Set<string>(APP_ROLES);
    if (roleCodes.length === 0 || roleCodes.some((code) => !allowedRoles.has(code))) return null;

    const roles = [...new Set(roleCodes)] as AppRole[];
    const merchantIds = user.merchantMemberships
      .filter((membership) => membership.merchant.status === "ACTIVE")
      .map((membership) => membership.merchantId);
    const driverProfileId = user.driver && user.driver.status !== "SUSPENDED"
      ? user.driver.id
      : undefined;

    return {
      userId: user.id,
      roles,
      merchantIds: [...new Set(merchantIds)],
      ...(driverProfileId ? { driverProfileId } : {}),
      // MFA must be verified by a dedicated server-side challenge flow.
      mfaVerified: false,
    };
  } catch {
    // Authentication fails closed if identity or authorization data is unavailable.
    return null;
  }
}
