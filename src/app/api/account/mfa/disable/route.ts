import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getSession, hashSessionToken, SESSION_COOKIE } from "@/lib/auth";
import { decryptMfaSecret, matchingTotpStep } from "@/lib/mfa";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 });
  try {
    const body = await request.json();
    const password = typeof body.password === "string" ? body.password : "";
    const code = typeof body.code === "string" ? body.code : "";
    const account = await prisma.userAccount.findUnique({ where: { id: user.id }, select: { passwordHash: true, mfaEnabled: true, mfaSecretEncrypted: true } });
    if (!account?.mfaEnabled || !account.mfaSecretEncrypted) return NextResponse.json({ error: "MFA etkin değil." }, { status: 409 });
    if (!(await bcrypt.compare(password, account.passwordHash))) return NextResponse.json({ error: "Parola doğrulanamadı." }, { status: 403 });
    const step = matchingTotpStep(decryptMfaSecret(account.mfaSecretEncrypted), code);
    if (step === null) return NextResponse.json({ error: "Doğrulama kodu geçersiz." }, { status: 400 });
    const token = (await cookies()).get(SESSION_COOKIE)?.value || "";
    const currentHash = token ? hashSessionToken(token) : "";
    await prisma.$transaction(async tx => {
      const disabled = await tx.userAccount.updateMany({ where: { id: user.id, mfaEnabled: true, OR: [{ mfaLastUsedStep: null }, { mfaLastUsedStep: { lt: BigInt(step) } }] }, data: { mfaEnabled: false, mfaSecretEncrypted: null, mfaPendingSecretEncrypted: null, mfaLastUsedStep: null } });
      if (disabled.count !== 1) throw new Error("MFA_CODE_REPLAYED");
      await tx.mfaBackupCode.deleteMany({ where: { userId: user.id } });
      await tx.authSession.updateMany({ where: { userId: user.id, revokedAt: null, tokenHash: { not: currentHash } }, data: { revokedAt: new Date() } });
      await tx.auditEvent.create({ data: { entityType: "UserAccount", entityId: user.id, actorId: user.id, action: "MFA_DISABLED" } });
    });
    return NextResponse.json({ data: { disabled: true, otherSessionsRevoked: true } });
  } catch {
    return NextResponse.json({ error: "MFA devre dışı bırakılamadı." }, { status: 503 });
  }
}
