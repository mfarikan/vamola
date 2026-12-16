import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getSession, hashSessionToken, SESSION_COOKIE } from "@/lib/auth";
import { decryptMfaSecret, generateBackupCodes, hashBackupCode, matchingTotpStep } from "@/lib/mfa";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 });
  try {
    const body = await request.json();
    const code = typeof body.code === "string" ? body.code : "";
    const account = await prisma.userAccount.findUnique({ where: { id: user.id }, select: { mfaPendingSecretEncrypted: true, mfaEnabled: true } });
    if (!account?.mfaPendingSecretEncrypted || account.mfaEnabled) return NextResponse.json({ error: "Bekleyen MFA kurulumu bulunamadı." }, { status: 409 });
    const secret = decryptMfaSecret(account.mfaPendingSecretEncrypted);
    const step = matchingTotpStep(secret, code);
    if (step === null) return NextResponse.json({ error: "Doğrulama kodu geçersiz." }, { status: 400 });
    const token = (await cookies()).get(SESSION_COOKIE)?.value || "";
    const currentHash = token ? hashSessionToken(token) : "";
    const codes = generateBackupCodes();
    const result = await prisma.$transaction(async tx => {
      const updated = await tx.userAccount.updateMany({
        where: { id: user.id, mfaEnabled: false, mfaPendingSecretEncrypted: account.mfaPendingSecretEncrypted },
        data: { mfaEnabled: true, mfaSecretEncrypted: account.mfaPendingSecretEncrypted, mfaPendingSecretEncrypted: null, mfaLastUsedStep: BigInt(step) }
      });
      if (updated.count !== 1) throw new Error("MFA_SETUP_CHANGED");
      await tx.mfaBackupCode.deleteMany({ where: { userId: user.id } });
      await tx.authSession.updateMany({ where: { userId: user.id, revokedAt: null, tokenHash: { not: currentHash } }, data: { revokedAt: new Date() } });
      await tx.mfaBackupCode.createMany({ data: codes.map(code => ({ userId: user.id, tokenHash: hashBackupCode(code) })) });
      await tx.auditEvent.create({ data: { entityType: "UserAccount", entityId: user.id, actorId: user.id, action: "MFA_ENABLED" } });
      return { enabled: true };
    });
    return NextResponse.json({ data: { ...result, backupCodes: codes } });
  } catch (error) {
    if (error instanceof Error && error.message === "MFA_SETUP_CHANGED") return NextResponse.json({ error: "MFA kurulumu değişti. Yeniden başlatın." }, { status: 409 });
    return NextResponse.json({ error: "MFA etkinleştirilemedi." }, { status: 503 });
  }
}
