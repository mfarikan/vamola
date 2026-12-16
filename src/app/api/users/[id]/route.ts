import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getSession();
  if (!actor) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 });
  if (actor.systemRole !== "ADMIN") return NextResponse.json({ error: "Bu işlem için sistem yöneticisi yetkisi gerekir." }, { status: 403 });
  const { id } = await params;
  if (id === actor.id) return NextResponse.json({ error: "Kendi yönetici hesabınızın rolünü veya etkinliğini bu ekrandan değiştiremezsiniz." }, { status: 409 });
  try {
    const body = await request.json();
    const data: Record<string, unknown> = {};
    if (typeof body.isActive === "boolean") data.isActive = body.isActive;
    const roles = ["USER", "ADMIN", "GOVERNANCE_ADMIN", "UNIT_MANAGER", "EDITOR", "REVIEWER", "VIEWER"];
    if (body.systemRole !== undefined) {
      if (typeof body.systemRole !== "string" || !roles.includes(body.systemRole)) return NextResponse.json({ error: "Sistem rolü geçersiz." }, { status: 400 });
      data.systemRole = body.systemRole;
    }
    const memberships = body.memberships;
    if (memberships !== undefined && !Array.isArray(memberships)) return NextResponse.json({ error: "Birim üyelikleri liste olmalıdır." }, { status: 400 });
    if (Array.isArray(memberships)) {
      const validRoles = ["UNIT_MANAGER", "DOCUMENT_OWNER", "EDITOR", "REVIEWER", "VIEWER"];
      if (memberships.length > 50 || memberships.some((m: any) => !m || typeof m.unitId !== "string" || !validRoles.includes(m.role)) || new Set(memberships.map((m: any) => m.unitId)).size !== memberships.length) {
        return NextResponse.json({ error: "Birim üyeliği veya birim rolü geçersiz." }, { status: 400 });
      }
      const units = await prisma.orgUnit.findMany({ where: { id: { in: memberships.map((m: any) => m.unitId) }, isActive: true }, select: { id: true } });
      if (units.length !== memberships.length) return NextResponse.json({ error: "Üyelikteki birimlerden biri bulunamadı veya aktif değil." }, { status: 400 });
    }
    if (!Object.keys(data).length && !Array.isArray(memberships)) return NextResponse.json({ error: "Güncellenecek alan bulunamadı." }, { status: 400 });
    const updated = await prisma.$transaction(async tx => {
      const existing = await tx.userAccount.findUnique({ where: { id }, select: { id: true } });
      if (!existing) throw new Error("USER_NOT_FOUND");
      if (Array.isArray(memberships)) {
        await tx.userUnitMembership.updateMany({ where: { userId: id, validTo: null }, data: { validTo: new Date() } });
        if (memberships.length) await tx.userUnitMembership.createMany({ data: memberships.map((m: any) => ({ userId: id, unitId: m.unitId, role: m.role })) });
      }
      if (body.isActive === false) await tx.authSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      const user = await tx.userAccount.update({
        where: { id }, data: data as never,
        select: { id: true, email: true, displayName: true, systemRole: true, isActive: true }
      });
      await tx.auditEvent.create({ data: { entityType: "UserAccount", entityId: id, actorId: actor.id, action: "USER_ACCESS_UPDATED", details: { fields: Object.keys(data), membershipsReplaced: Array.isArray(memberships) } } });
      return user;
    });
    return NextResponse.json({ data: updated });
  } catch (error) {
    if (error instanceof Error && error.message === "USER_NOT_FOUND") return NextResponse.json({ error: "Kullanıcı bulunamadı." }, { status: 404 });
    return NextResponse.json({ error: "Kullanıcı yetkileri güncellenemedi." }, { status: 409 });
  }
}
