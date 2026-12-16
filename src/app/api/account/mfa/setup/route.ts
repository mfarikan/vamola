import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { encryptMfaSecret, generateTotpSecret } from "@/lib/mfa";

export const runtime = "nodejs";

export async function POST() {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 });
  try {
    const account = await prisma.userAccount.findUnique({ where: { id: user.id }, select: { mfaEnabled: true } });
    if (!account || account.mfaEnabled) return NextResponse.json({ error: "MFA zaten etkin veya hesap bulunamadı." }, { status: 409 });
    const secret = generateTotpSecret();
    const encrypted = encryptMfaSecret(secret);
    await prisma.userAccount.update({ where: { id: user.id }, data: { mfaPendingSecretEncrypted: encrypted } });
    const label = encodeURIComponent("VAMOLA:" + user.email);
    const issuer = encodeURIComponent("VAMOLA");
    const otpauthUri = "otpauth://totp/" + label + "?secret=" + secret + "&issuer=" + issuer + "&algorithm=SHA1&digits=6&period=30";
    return NextResponse.json({ data: { secret, otpauthUri } });
  } catch {
    return NextResponse.json({ error: "MFA kurulumu başlatılamadı. MFA_ENCRYPTION_KEY yapılandırmasını kontrol edin." }, { status: 503 });
  }
}
