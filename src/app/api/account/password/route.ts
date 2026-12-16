import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getSession, hashSessionToken, SESSION_COOKIE } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 });
  try {
    const body = await request.json();
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
    if (!currentPassword || newPassword.length < 12 || newPassword.length > 128 || Buffer.byteLength(newPassword, "utf8") > 72) {
      return NextResponse.json({ error: "Yeni parola en az 12 karakter olmalı ve 72 baytı aşmamalıdır." }, { status: 400 });
    }
    const account = await prisma.userAccount.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
    if (!account || !(await bcrypt.compare(currentPassword, account.passwordHash))) {
      return NextResponse.json({ error: "Mevcut parola doğrulanamadı." }, { status: 403 });
    }
    const token = (await cookies()).get(SESSION_COOKIE)?.value || "";
    if (!token) return NextResponse.json({ error: "Oturum doğrulanamadı." }, { status: 401 });
    const currentHash = hashSessionToken(token);
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await prisma.$transaction(async tx => {
      await tx.userAccount.update({ where: { id: user.id }, data: { passwordHash } });
      await tx.authSession.updateMany({ where: { userId: user.id, revokedAt: null, tokenHash: { not: currentHash } }, data: { revokedAt: new Date() } });
      await tx.auditEvent.create({ data: { entityType: "UserAccount", entityId: user.id, actorId: user.id, action: "PASSWORD_CHANGED" } });
    });
    return NextResponse.json({ data: { changed: true, otherSessionsRevoked: true } });
  } catch {
    return NextResponse.json({ error: "Parola değiştirilemedi." }, { status: 503 });
  }
}
