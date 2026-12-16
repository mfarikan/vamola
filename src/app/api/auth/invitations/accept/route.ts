import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { isValidSystemAccountRole, isValidUnitMembershipRole } from "@/lib/authorization";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const token = typeof body.token === "string" ? body.token : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (token.length < 32 || token.length > 128 || password.length < 12 || password.length > 128 || Buffer.byteLength(password, "utf8") > 72) {
      return NextResponse.json({ error: "Davet bağlantısı veya parola geçersiz." }, { status: 400 });
    }
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.$transaction(async tx => {
      const invitation = await tx.userInvitation.findFirst({
        where: { tokenHash, acceptedAt: null, expiresAt: { gt: new Date() } }
      });
      if (!invitation || !isValidSystemAccountRole(invitation.systemRole) || !Array.isArray(invitation.memberships)) {
        throw new Error("INVITATION_INVALID");
      }
      const memberships = invitation.memberships as Array<{ unitId: string; role: string }>;
      if (
        memberships.length > 50 ||
        memberships.some(m => !m || typeof m.unitId !== "string" || !m.unitId || !isValidUnitMembershipRole(m.role)) ||
        new Set(memberships.map(m => m.unitId)).size !== memberships.length
      ) {
        throw new Error("INVITATION_INVALID");
      }
      const consumed = await tx.userInvitation.updateMany({
        where: { id: invitation.id, acceptedAt: null, expiresAt: { gt: new Date() } },
        data: { acceptedAt: new Date() }
      });
      if (consumed.count !== 1) throw new Error("INVITATION_INVALID");

      const activeUnits = await tx.orgUnit.findMany({ where: { id: { in: memberships.map(m => m.unitId) }, isActive: true }, select: { id: true } });
      if (activeUnits.length !== memberships.length) throw new Error("INVITATION_UNIT_INACTIVE");
      const created = await tx.userAccount.create({
        data: {
          email: invitation.email,
          displayName: invitation.displayName,
          systemRole: invitation.systemRole,
          passwordHash,
          memberships: { create: memberships.map(m => ({ unitId: m.unitId, role: m.role })) }
        },
        select: { id: true, email: true }
      });
      await tx.auditEvent.create({ data: { entityType: "UserAccount", entityId: created.id, actorId: created.id, action: "USER_INVITATION_ACCEPTED", details: { invitationId: invitation.id } } });
      return created;
    });
    return NextResponse.json({ data: { created: true, email: user.email } }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "INVITATION_UNIT_INACTIVE") return NextResponse.json({ error: "Davet edilen birimlerden biri artık etkin değil. Yöneticiyle iletişime geçin." }, { status: 409 });
    if (error instanceof Error && error.message === "INVITATION_INVALID") return NextResponse.json({ error: "Davet bağlantısı geçersiz, süresi dolmuş veya kullanılmış." }, { status: 400 });
    return NextResponse.json({ error: "Hesap oluşturulamadı. E-posta adresi zaten kullanılıyor olabilir." }, { status: 409 });
  }
}
