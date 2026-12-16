import { NextRequest, NextResponse } from "next/server";
import { randomBytes, createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getApplicationBaseUrl, isTransactionalEmailConfigured, sendTransactionalEmail } from "@/lib/email";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return NextResponse.json({ data: { accepted: true } });
    }
    if (!isTransactionalEmailConfigured()) throw new Error("EMAIL_PROVIDER_NOT_CONFIGURED");
    const baseUrl = getApplicationBaseUrl();
    const user = await prisma.userAccount.findUnique({ where: { email }, select: { id: true, email: true, isActive: true } });
    if (!user || !user.isActive) return NextResponse.json({ data: { accepted: true } });

    const since = new Date(Date.now() - 60 * 60 * 1000);
    await prisma.passwordResetToken.deleteMany({ where: { userId: user.id, OR: [{ expiresAt: { lt: new Date() } }, { usedAt: { not: null }, createdAt: { lt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } }] } });
    const recent = await prisma.passwordResetToken.count({ where: { userId: user.id, createdAt: { gt: since } } });
    if (recent >= 3) return NextResponse.json({ data: { accepted: true } });

    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const record = await prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + 30 * 60 * 1000) }
    });
    const url = new URL("/reset-password", baseUrl);
    url.searchParams.set("token", token);
    try {
      await sendTransactionalEmail({
        to: user.email,
        subject: "VAMOLA hesap parolası sıfırlama",
        text: "Parolanızı yenilemek için bu bağlantıyı 30 dakika içinde açın: " + url.toString() + "\nBu isteği siz yapmadıysanız e-postayı dikkate almayın.",
        html: "<p>Parolanızı yenilemek için aşağıdaki bağlantıyı 30 dakika içinde açın.</p><p><a href=\"" + url.toString() + "\">Parolamı yenile</a></p><p>Bu isteği siz yapmadıysanız e-postayı dikkate almayın.</p>"
      });
    } catch {
      await prisma.passwordResetToken.delete({ where: { id: record.id } });
      throw new Error("EMAIL_DELIVERY_FAILED");
    }
    return NextResponse.json({ data: { accepted: true } });
  } catch (error) {
    if (error instanceof Error && (error.message === "EMAIL_PROVIDER_NOT_CONFIGURED" || error.message === "APP_BASE_URL_NOT_CONFIGURED" || error.message === "EMAIL_DELIVERY_FAILED")) {
      return NextResponse.json({ error: "Parola kurtarma e-postası gönderilemiyor. E-posta hizmeti yapılandırılmalıdır." }, { status: 503 });
    }
    return NextResponse.json({ error: "İstek işlenemedi." }, { status: 503 });
  }
}
