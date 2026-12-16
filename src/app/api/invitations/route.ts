import { NextRequest, NextResponse } from "next/server";
import { randomBytes, createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { getApplicationBaseUrl, isTransactionalEmailConfigured, sendTransactionalEmail } from "@/lib/email";

export const runtime = "nodejs";
const systemRoles = ["USER", "ADMIN", "GOVERNANCE_ADMIN", "UNIT_MANAGER", "EDITOR", "REVIEWER", "VIEWER"];
const unitRoles = ["UNIT_MANAGER", "DOCUMENT_OWNER", "EDITOR", "REVIEWER", "VIEWER"];

export async function POST(request: NextRequest) {
  const actor = await getSession();
  if (!actor) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 });
  if (actor.systemRole !== "ADMIN") return NextResponse.json({ error: "Yalnızca sistem yöneticisi davet gönderebilir." }, { status: 403 });
  try {
    if (!isTransactionalEmailConfigured()) return NextResponse.json({ error: "Davet gönderimi için e-posta hizmeti yapılandırılmalıdır." }, { status: 503 });
    const baseUrl = getApplicationBaseUrl();
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
    const systemRole = typeof body.systemRole === "string" ? body.systemRole : "USER";
    const memberships = Array.isArray(body.memberships) ? body.memberships : [];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || displayName.length < 2 || displayName.length > 120 || !systemRoles.includes(systemRole) || memberships.length > 50) {
      return NextResponse.json({ error: "Davet bilgileri geçersiz." }, { status: 400 });
    }
    if (memberships.some((m: any) => !m || typeof m.unitId !== "string" || !unitRoles.includes(m.role)) || new Set(memberships.map((m: any) => m.unitId)).size !== memberships.length) {
      return NextResponse.json({ error: "Birim üyeliği veya rolü geçersiz." }, { status: 400 });
    }
    await prisma.userInvitation.deleteMany({ where: { email, OR: [{ expiresAt: { lt: new Date() } }, { acceptedAt: { not: null }, createdAt: { lt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } }] } });
    const [existing, units, recent] = await Promise.all([
      prisma.userAccount.findUnique({ where: { email }, select: { id: true } }),
      prisma.orgUnit.findMany({ where: { id: { in: memberships.map((m: any) => m.unitId) }, isActive: true }, select: { id: true } }),
      prisma.userInvitation.count({ where: { email, createdAt: { gt: new Date(Date.now() - 24 * 60 * 60 * 1000) }, acceptedAt: null } })
    ]);
    if (existing) return NextResponse.json({ error: "Bu e-posta adresiyle bir kullanıcı hesabı zaten var." }, { status: 409 });
    if (units.length !== memberships.length) return NextResponse.json({ error: "Davet birimlerinden biri bulunamadı veya aktif değil." }, { status: 400 });
    if (recent >= 3) return NextResponse.json({ error: "Bu e-posta adresine son 24 saatte en fazla üç davet gönderilebilir." }, { status: 429 });

    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const invitation = await prisma.userInvitation.create({
      data: { email, displayName, systemRole, memberships, tokenHash, expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000), createdBy: actor.id }
    });
    const url = new URL("/accept-invitation", baseUrl);
    url.searchParams.set("token", token);
    try {
      await sendTransactionalEmail({
        to: email,
        subject: "VAMOLA kullanıcı daveti",
        text: "VAMOLA hesabınızı oluşturmak için 48 saat içinde bu bağlantıyı açın: " + url.toString(),
        html: "<p>VAMOLA sistemine davet edildiniz.</p><p><a href=\"" + url.toString() + "\">Hesabınızı oluşturun</a></p><p>Bağlantı 48 saat geçerlidir.</p>"
      });
    } catch {
      await prisma.userInvitation.delete({ where: { id: invitation.id } });
      throw new Error("EMAIL_DELIVERY_FAILED");
    }
    await prisma.auditEvent.create({ data: { entityType: "UserInvitation", entityId: invitation.id, actorId: actor.id, action: "USER_INVITATION_SENT", details: { email, systemRole, membershipCount: memberships.length } } });
    return NextResponse.json({ data: { sent: true, expiresAt: invitation.expiresAt } }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "EMAIL_DELIVERY_FAILED") return NextResponse.json({ error: "Davet e-postası gönderilemedi." }, { status: 503 });
    return NextResponse.json({ error: "Davet oluşturulamadı." }, { status: 503 });
  }
}
