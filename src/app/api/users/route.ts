import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  const actor = await getSession();
  if (!actor) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 });
  if (actor.systemRole !== "ADMIN") return NextResponse.json({ error: "Bu işlem için sistem yöneticisi yetkisi gerekir." }, { status: 403 });
  const users = await prisma.userAccount.findMany({
    select: { id: true, email: true, displayName: true, systemRole: true, isActive: true, mfaEnabled: true, createdAt: true,
      memberships: { where: { validTo: null }, select: { id: true, unitId: true, role: true, unit: { select: { code: true, name: true, isActive: true } } } } },
    orderBy: { displayName: "asc" }
  });
  return NextResponse.json({ data: users });
}

export async function POST(request: NextRequest) {
  const actor = await getSession();
  if (!actor) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 });
  if (actor.systemRole !== "ADMIN") return NextResponse.json({ error: "Bu işlem için sistem yöneticisi yetkisi gerekir." }, { status: 403 });
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const systemRole = typeof body.systemRole === "string" ? body.systemRole : "USER";
    const allowedRoles = ["USER", "ADMIN", "GOVERNANCE_ADMIN", "UNIT_MANAGER", "EDITOR", "REVIEWER", "VIEWER"];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || displayName.length < 2 || displayName.length > 120 || password.length < 12 || password.length > 128 || Buffer.byteLength(password, "utf8") > 72 || !allowedRoles.includes(systemRole)) {
      return NextResponse.json({ error: "Kullanıcı bilgileri, sistem rolü veya parola politikası geçersiz." }, { status: 400 });
    }
    const memberships = Array.isArray(body.memberships) ? body.memberships : [];
    if (memberships.length > 50) return NextResponse.json({ error: "En fazla 50 birim üyeliği tanımlanabilir." }, { status: 400 });
    const validRoles = ["UNIT_MANAGER", "DOCUMENT_OWNER", "EDITOR", "REVIEWER", "VIEWER"];
    const unitIds = memberships.map((m: any) => m?.unitId);
    if (memberships.some((m: any) => !m || typeof m.unitId !== "string" || !validRoles.includes(m.role)) || new Set(unitIds).size !== unitIds.length) {
      return NextResponse.json({ error: "Birim üyeliği veya birim rolü geçersiz." }, { status: 400 });
    }
    const units = await prisma.orgUnit.findMany({ where: { id: { in: unitIds }, isActive: true }, select: { id: true } });
    if (units.length !== unitIds.length) return NextResponse.json({ error: "Üyelikteki birimlerden biri bulunamadı veya aktif değil." }, { status: 400 });
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.$transaction(async tx => {
      const created = await tx.userAccount.create({
        data: { email, displayName, passwordHash, systemRole,
          memberships: { create: memberships.map((m: any) => ({ unitId: m.unitId, role: m.role })) } },
        select: { id: true, email: true, displayName: true, systemRole: true, isActive: true }
      });
      await tx.auditEvent.create({ data: { entityType: "UserAccount", entityId: created.id, actorId: actor.id, action: "USER_CREATED", details: { systemRole, unitMembershipCount: memberships.length } } });
      return created;
    });
    return NextResponse.json({ data: user }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Kullanıcı oluşturulamadı. E-posta adresinin daha önce kullanılmadığını kontrol edin." }, { status: 409 });
  }
}
