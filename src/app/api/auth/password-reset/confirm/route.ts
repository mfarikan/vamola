import { NextRequest, NextResponse } from "next/server";
import { randomBytes, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const token = typeof body.token === "string" ? body.token : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (token.length < 32 || token.length > 128 || password.length < 12 || password.length > 128 || Buffer.byteLength(password, "utf8") > 72) {
      return NextResponse.json({ error: "Bağlantı veya parola geçersiz." }, { status: 400 });
    }
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const passwordHash = await bcrypt.hash(password, 12);
    const replacementToken = randomBytes(32).toString("base64url");
    const replacementHash = createHash("sha256").update(replacementToken).digest("hex");
    const result = await prisma.$transaction(async tx => {
      const record = await tx.passwordResetToken.findFirst({
        where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() }, user: { isActive: true } },
        select: { id: true, userId: true }
      });
      if (!record) throw new Error("RESET_TOKEN_INVALID");
      const consumed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() }
      });
      if (consumed.count !== 1) throw new Error("RESET_TOKEN_INVALID");
      await tx.userAccount.update({ where: { id: record.userId }, data: { passwordHash } });
      await tx.authSession.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.passwordResetToken.updateMany({ where: { userId: record.userId, usedAt: null }, data: { usedAt: new Date() } });
      await tx.auditEvent.create({ data: { entityType: "UserAccount", entityId: record.userId, actorId: record.userId, action: "PASSWORD_RESET" } });
      return { userId: record.userId };
    });
    return NextResponse.json({ data: { reset: true } });
  } catch (error) {
    if (error instanceof Error && error.message === "RESET_TOKEN_INVALID") return NextResponse.json({ error: "Bağlantı geçersiz, süresi dolmuş veya daha önce kullanılmış." }, { status: 400 });
    return NextResponse.json({ error: "Parola sıfırlanamadı." }, { status: 503 });
  }
}
