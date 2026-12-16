import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const SESSION_COOKIE = "vamola_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 8;
export const SYSTEM_ROLES = ["USER", "ADMIN", "GOVERNANCE_ADMIN", "UNIT_MANAGER", "EDITOR", "REVIEWER", "VIEWER"] as const;
export type SystemRole = typeof SYSTEM_ROLES[number];
export type SessionUser = {
  id: string; email: string; displayName: string; systemRole: string; mfaEnabled: boolean;
  memberships: Array<{ unitId: string; role: string; validFrom: Date; validTo: Date | null }>;
};

export function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
  await prisma.authSession.create({ data: { tokenHash: hashSessionToken(token), userId, expiresAt } });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", expires: expiresAt });
}

export async function clearSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token && token.length <= 128) {
    await prisma.authSession.updateMany({
      where: { tokenHash: hashSessionToken(token), revokedAt: null },
      data: { revokedAt: new Date() }
    });
  }
  jar.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    expires: new Date(0)
  });
}

export async function resolveSessionToken(token: string | undefined, db = prisma, now = new Date()): Promise<SessionUser | null> {
  if (!token || token.length > 128) return null;
  const session = await db.authSession.findFirst({
    where: { tokenHash: hashSessionToken(token), revokedAt: null, expiresAt: { gt: now }, user: { isActive: true } },
    include: { user: { include: { memberships: { include: { unit: { select: { isActive: true } } } } } } }
  });
  if (!session) return null;
  return {
    id: session.user.id, email: session.user.email, displayName: session.user.displayName, systemRole: session.user.systemRole, mfaEnabled: session.user.mfaEnabled,
    memberships: session.user.memberships.filter((m: { unit: { isActive: boolean }; validFrom: Date; validTo: Date | null }) => m.unit.isActive && m.validFrom <= now && (!m.validTo || m.validTo > now))
  };
}

export async function getSession(): Promise<SessionUser | null> {
  const jar = await cookies();
  return resolveSessionToken(jar.get(SESSION_COOKIE)?.value);
}

export async function requireSession() {
  const user = await getSession();
  if (!user) return { user: null, response: NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 }) };
  return { user, response: null };
}

export { hasSystemRole, hasUnitRole, canReadDocument, canEditDocument, canReviewDocument, canDecideApprovalTask, canRemoveDocumentOwner, isSystemAdministrator, canManageDocumentAccess } from "@/lib/authorization";
export type { AccessGrant } from "@/lib/authorization";
