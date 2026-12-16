import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";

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
    if (!email || !password || email.length > 254 || password.length > 1024 || Buffer.byteLength(password, "utf8") > 72) {
      return NextResponse.json({ error: "E-posta veya parola hatalı." }, { status: 401 });
    }

    const identifier = digest(email);
    const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
    const ipHash = digest(forwarded);
    const user = await prisma.userAccount.findUnique({ where: { email } });
    const valid = user ? await bcrypt.compare(password, user.passwordHash) : false;
    const since = new Date(Date.now() - WINDOW_MS);
    const old = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const blocked = await prisma.$transaction(async tx => {
      const [emailFailures, ipFailures] = await Promise.all([
        tx.loginAttempt.count({ where: { identifier, succeeded: false, attemptedAt: { gt: since } } }),
        tx.loginAttempt.count({ where: { ipHash, succeeded: false, attemptedAt: { gt: since } } })
      ]);
      if (emailFailures >= MAX_FAILURES || ipFailures >= MAX_FAILURES * 10) return true;
      await tx.loginAttempt.create({ data: { identifier, ipHash, succeeded: !!user && valid && user.isActive } });
      await Promise.all([
        tx.loginAttempt.deleteMany({ where: { identifier, attemptedAt: { lt: old } } }),
        tx.loginAttempt.deleteMany({ where: { ipHash, attemptedAt: { lt: old } } })
      ]);
      return false;
    }, { isolationLevel: "Serializable" });

    if (blocked) return NextResponse.json({ error: "Çok fazla başarısız giriş denemesi. 15 dakika sonra yeniden deneyin." }, { status: 429, headers: { "Retry-After": "900" } });
    if (!user || !valid || !user.isActive) return NextResponse.json({ error: "E-posta veya parola hatalı." }, { status: 401 });

    await createSession(user.id);
    await prisma.auditEvent.create({ data: { entityType: "UserAccount", entityId: user.id, actorId: user.id, action: "SESSION_CREATED" } });
    return NextResponse.json({ data: { id: user.id, email: user.email, displayName: user.displayName, systemRole: user.systemRole } });
  } catch {
    return NextResponse.json({ error: "Oturum açılamadı." }, { status: 503 });
  }
}
