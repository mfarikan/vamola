import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
import { decryptMfaSecret, hashBackupCode, matchingTotpStep } from "@/lib/mfa";

export const runtime = "nodejs";
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const totpCode = typeof body.totpCode === "string" ? body.totpCode : "";
    const backupCode = typeof body.backupCode === "string" ? body.backupCode : "";
    if (!email || !password || email.length > 254 || password.length > 1024 || Buffer.byteLength(password, "utf8") > 72) {
      return NextResponse.json({ error: "E-posta veya parola hatalı." }, { status: 401 });
    }

    const identifier = digest(email);
    const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
    const ipHash = digest(forwarded);
    const since = new Date(Date.now() - WINDOW_MS);
    const old = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const attempt = await prisma.$transaction(async tx => {
      const [emailFailures, ipFailures] = await Promise.all([
        tx.loginAttempt.count({ where: { identifier, succeeded: false, attemptedAt: { gt: since } } }),
        tx.loginAttempt.count({ where: { ipHash, succeeded: false, attemptedAt: { gt: since } } })
      ]);
      if (emailFailures >= MAX_FAILURES || ipFailures >= MAX_FAILURES * 10) return { blocked: true, id: "" };
      const created = await tx.loginAttempt.create({ data: { identifier, ipHash, succeeded: false } });
      await Promise.all([
        tx.loginAttempt.deleteMany({ where: { identifier, attemptedAt: { lt: old } } }),
        tx.loginAttempt.deleteMany({ where: { ipHash, attemptedAt: { lt: old } } })
      ]);
      return { blocked: false, id: created.id };
    }, { isolationLevel: "Serializable" });

    if (attempt.blocked) return NextResponse.json({ error: "Çok fazla başarısız giriş denemesi. 15 dakika sonra yeniden deneyin." }, { status: 429, headers: { "Retry-After": "900" } });
    const user = await prisma.userAccount.findUnique({ where: { email } });
    const valid = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!user || !valid || !user.isActive) return NextResponse.json({ error: "E-posta veya parola hatalı." }, { status: 401 });

    if (user.mfaEnabled) {
      if (totpCode && backupCode) return NextResponse.json({ error: "Tek seferde yalnızca bir doğrulama kodu kullanın." }, { status: 400 });
      if (!totpCode && !backupCode) {
        // Keep this attempt unsuccessful until the second factor is verified.
        // Otherwise repeated password-only challenges would bypass the MFA rate limit.
        return NextResponse.json({ data: { mfaRequired: true } });
      }
      let verified = false;
      if (totpCode && user.mfaSecretEncrypted) {
        const step = matchingTotpStep(decryptMfaSecret(user.mfaSecretEncrypted), totpCode);
        if (step !== null) {
          const accepted = await prisma.userAccount.updateMany({
            where: { id: user.id, mfaEnabled: true, OR: [{ mfaLastUsedStep: null }, { mfaLastUsedStep: { lt: BigInt(step) } }] },
            data: { mfaLastUsedStep: BigInt(step) }
          });
          verified = accepted.count === 1;
        }
      }
      if (backupCode) {
        const consumed = await prisma.$transaction(async tx => {
          const result = await tx.mfaBackupCode.updateMany({
            where: { userId: user.id, tokenHash: hashBackupCode(backupCode), usedAt: null },
            data: { usedAt: new Date() }
          });
          if (result.count === 1) await tx.auditEvent.create({
            data: { entityType: "UserAccount", entityId: user.id, actorId: user.id, action: "MFA_BACKUP_CODE_USED" }
          });
          return result.count === 1;
        });
        verified = consumed;
      }
      if (!verified) return NextResponse.json({ error: "Doğrulama kodu geçersiz." }, { status: 401 });
    }

    await prisma.loginAttempt.update({ where: { id: attempt.id }, data: { succeeded: true } });
    await createSession(user.id);
    await prisma.auditEvent.create({ data: { entityType: "UserAccount", entityId: user.id, actorId: user.id, action: "SESSION_CREATED" } });
    return NextResponse.json({ data: { id: user.id, email: user.email, displayName: user.displayName, systemRole: user.systemRole } });
  } catch {
    return NextResponse.json({ error: "Oturum açılamadı." }, { status: 503 });
  }
}

