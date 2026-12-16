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

export async function getSession(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token || token.length > 128) return null;
  const session = await prisma.authSession.findFirst({
    where: { tokenHash: hashSessionToken(token), revokedAt: null, expiresAt: { gt: new Date() }, user: { isActive: true } },
    include: { user: { include: { memberships: { include: { unit: { select: { isActive: true } } } } } } }
  });
  if (!session) return null;
  const now = new Date();
  return {
    id: session.user.id, email: session.user.email, displayName: session.user.displayName, systemRole: session.user.systemRole, mfaEnabled: session.user.mfaEnabled,
    memberships: session.user.memberships.filter(m => m.unit.isActive && m.validFrom <= now && (!m.validTo || m.validTo > now))
  };
}

export async function requireSession() {
  const user = await getSession();
  if (!user) return { user: null, response: NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 }) };
  return { user, response: null };
}

export function hasSystemRole(user: SessionUser, roles: readonly string[]) {
  return user.systemRole === "ADMIN" || roles.includes(user.systemRole);
}

export function hasUnitRole(user: SessionUser, unitId: string, roles: readonly string[]) {
  return user.systemRole === "ADMIN" || user.memberships.some(m => m.unitId === unitId && roles.includes(m.role));
}

export async function clearSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await prisma.authSession.updateMany({
    where: { tokenHash: hashSessionToken(token), revokedAt: null }, data: { revokedAt: new Date() }
  });
  jar.set(SESSION_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", expires: new Date(0) });
}


export function canReadDocument(user: SessionUser, ownerUnitId: string | null) {
  if (user.systemRole === "ADMIN" || user.systemRole === "GOVERNANCE_ADMIN") return true;
  return !!ownerUnitId && user.memberships.some(m => m.unitId === ownerUnitId);
}

export function canEditDocument(user: SessionUser, ownerUnitId: string | null) {
  if (user.systemRole === "ADMIN" || user.systemRole === "GOVERNANCE_ADMIN") return true;
  if (!ownerUnitId) return false;
  return user.memberships.some(m => m.unitId === ownerUnitId && ["UNIT_MANAGER", "DOCUMENT_OWNER", "EDITOR"].includes(m.role));
}

export function canReviewDocument(user: SessionUser, ownerUnitId: string | null) {
  if (user.systemRole === "ADMIN" || user.systemRole === "GOVERNANCE_ADMIN") return true;
  if (!ownerUnitId) return false;
  return user.memberships.some(m => m.unitId === ownerUnitId && ["UNIT_MANAGER", "REVIEWER"].includes(m.role));
}

export function isSystemAdministrator(user: SessionUser) {
  return user.systemRole === "ADMIN";
}
