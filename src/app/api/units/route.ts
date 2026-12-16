import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, hasSystemRole, canReadDocument } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  try {
    const includeInactive = new URL(request.url).searchParams.get("includeInactive") === "true";
    const scoped = auth.user!.systemRole === "ADMIN" || auth.user!.systemRole === "GOVERNANCE_ADMIN" ? {} : { id: { in: auth.user!.memberships.map(m => m.unitId) } };
    const units = await prisma.orgUnit.findMany({
      where: { ...scoped, ...(includeInactive && hasSystemRole(auth.user!, ["GOVERNANCE_ADMIN"]) ? {} : { isActive: true }) },
      orderBy: [{ parentId: "asc" }, { name: "asc" }]
    });
    return NextResponse.json({ data: units });
  } catch {
    return NextResponse.json({ error: "Birimler alınamadı. Önce veritabanını yapılandırın." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  if (!hasSystemRole(auth.user!, ["GOVERNANCE_ADMIN"])) return NextResponse.json({ error: "Birim yönetimi için yönetim yetkisi gerekir." }, { status: 403 });
  try {
    const body = await request.json();
    const code = typeof body.code === "string" ? body.code.trim() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!code || !name) return NextResponse.json({ error: "Birim kodu ve adı zorunludur." }, { status: 400 });
    const parentId = typeof body.parentId === "string" && body.parentId ? body.parentId : null;
    if (parentId) {
      const parent = await prisma.orgUnit.findFirst({ where: { id: parentId, isActive: true }, select: { id: true } });
      if (!parent) return NextResponse.json({ error: "Üst birim bulunamadı veya aktif değil." }, { status: 400 });
    }
    const unit = await prisma.$transaction(async tx => {
      const created = await tx.orgUnit.create({ data: { code, name, parentId } });
      await tx.orgUnitHistory.create({
        data: { unitId: created.id, action: "CREATED", newName: name, newCode: code, newParentId: parentId, note: "Birim oluşturuldu." }
      });
      await tx.auditEvent.create({ data: { entityType: "OrgUnit", entityId: created.id, actorId: auth.user!.id, action: "CREATED", details: { code, name, parentId } } });
      return created;
    });
    return NextResponse.json({ data: unit }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Birim oluşturulamadı. Birim kodunun benzersiz olduğunu kontrol edin." }, { status: 409 });
  }
}
