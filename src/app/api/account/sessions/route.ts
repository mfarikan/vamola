import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getSession, hashSessionToken, SESSION_COOKIE, clearSession } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 });
  const token = (await cookies()).get(SESSION_COOKIE)?.value || "";
  const currentHash = token ? hashSessionToken(token) : "";
  const sessions = await prisma.authSession.findMany({
    where: { userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } },
    select: { id: true, tokenHash: true, createdAt: true, expiresAt: true },
    orderBy: { createdAt: "desc" }
  });
  return NextResponse.json({ data: sessions.map(s => ({ id: s.id, createdAt: s.createdAt, expiresAt: s.expiresAt, current: s.tokenHash === currentHash })) });
}

export async function DELETE(request: NextRequest) {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 });
  try {
    const body = await request.json();
    if (typeof body.sessionId !== "string" || !body.sessionId) return NextResponse.json({ error: "Oturum kimliği gereklidir." }, { status: 400 });
    const session = await prisma.authSession.findFirst({ where: { id: body.sessionId, userId: user.id, revokedAt: null }, select: { id: true, tokenHash: true } });
    if (!session) return NextResponse.json({ error: "Etkin oturum bulunamadı." }, { status: 404 });
    const token = (await cookies()).get(SESSION_COOKIE)?.value || "";
    const current = !!token && session.tokenHash === hashSessionToken(token);
    await prisma.authSession.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
    await prisma.auditEvent.create({ data: { entityType: "UserAccount", entityId: user.id, actorId: user.id, action: "SESSION_REVOKED", details: { sessionId: session.id, current } } });
    if (current) await clearSession();
    return NextResponse.json({ data: { revoked: true, current } });
  } catch {
    return NextResponse.json({ error: "Oturum iptal edilemedi." }, { status: 400 });
  }
}
