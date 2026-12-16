import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, hasSystemRole } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  if (!hasSystemRole(auth.user!, ["GOVERNANCE_ADMIN"])) return NextResponse.json({ error: "Birim yönetimi için yönetim yetkisi gerekir." }, { status: 403 });
  try {
    const { id } = await params;
    const unit = await prisma.orgUnit.findUnique({
      where: { id },
      include: {
        parent: { select: { id: true, code: true, name: true } },
        children: { select: { id: true, code: true, name: true, isActive: true } },
        history: { orderBy: { changedAt: "desc" }, take: 100 }
      }
    });
    if (!unit) return NextResponse.json({ error: "Birim bulunamadı." }, { status: 404 });
    return NextResponse.json({ data: unit });
  } catch {
    return NextResponse.json({ error: "Birim geçmişi alınamadı." }, { status: 503 });
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  if (!hasSystemRole(auth.user!, ["GOVERNANCE_ADMIN"])) return NextResponse.json({ error: "Birim yönetimi için yönetim yetkisi gerekir." }, { status: 403 });
  try {
    const { id } = await params;
    const body = await request.json();
    const before = await prisma.orgUnit.findUnique({ where: { id } });
    if (!before) return NextResponse.json({ error: "Birim bulunamadı." }, { status: 404 });
    const data: Record<string, unknown> = {};
    if ("name" in body) {
      if (typeof body.name !== "string" || !body.name.trim()) return NextResponse.json({ error: "Birim adı boş bırakılamaz." }, { status: 400 });
      data.name = body.name.trim();
    }
    if ("code" in body) {
      if (typeof body.code !== "string" || !body.code.trim()) return NextResponse.json({ error: "Birim kodu boş bırakılamaz." }, { status: 400 });
      data.code = body.code.trim();
    }
    if ("parentId" in body) {
      if (body.parentId !== null && typeof body.parentId !== "string") return NextResponse.json({ error: "Üst birim seçimi geçersiz." }, { status: 400 });
      const parentId = body.parentId || null;
      if (parentId === id) return NextResponse.json({ error: "Bir birim kendisinin üst birimi olamaz." }, { status: 400 });
      if (parentId) {
        let cursor = await prisma.orgUnit.findUnique({ where: { id: parentId }, select: { id: true, parentId: true, isActive: true } });
        if (!cursor || !cursor.isActive) return NextResponse.json({ error: "Üst birim bulunamadı veya aktif değil." }, { status: 400 });
        const visited = new Set<string>();
        while (cursor) {
          if (cursor.id === id) return NextResponse.json({ error: "Organizasyon hiyerarşisinde döngü oluşturulamaz." }, { status: 409 });
          if (visited.has(cursor.id)) return NextResponse.json({ error: "Mevcut organizasyon hiyerarşisinde döngü tespit edildi." }, { status: 409 });
          visited.add(cursor.id);
          cursor = cursor.parentId ? await prisma.orgUnit.findUnique({ where: { id: cursor.parentId }, select: { id: true, parentId: true, isActive: true } }) : null;
        }
      }
      data.parentId = parentId;
    }
    if (typeof body.isActive === "boolean") {
      if (body.isActive === true && before.parentId) {
        const parent = await prisma.orgUnit.findUnique({ where: { id: before.parentId }, select: { isActive: true } });
        if (!parent?.isActive) return NextResponse.json({ error: "Önce üst birimi yeniden etkinleştirin." }, { status: 409 });
      }
      if (body.isActive === false) {
        const activeChildren = await prisma.orgUnit.count({ where: { parentId: id, isActive: true } });
        if (activeChildren > 0) return NextResponse.json({ error: "Önce bu birimin aktif alt birimlerini yeniden konumlandırın veya pasifleştirin." }, { status: 409 });
      }
      data.isActive = body.isActive;
      data.validTo = body.isActive ? null : new Date();
    }
    if (Object.keys(data).length === 0) return NextResponse.json({ error: "Güncellenecek alan bulunamadı." }, { status: 400 });
    const unit = await prisma.$transaction(async tx => {
      const updated = await tx.orgUnit.update({ where: { id }, data: data as never });
      await tx.orgUnitHistory.create({
        data: {
          unitId: id,
          action: body.isActive === false ? "DEACTIVATED" : body.isActive === true ? "REACTIVATED" : "UPDATED",
          oldName: before.name, newName: updated.name,
          oldCode: before.code, newCode: updated.code,
          oldParentId: before.parentId, newParentId: updated.parentId,
          note: typeof body.note === "string" ? body.note : null
        }
      });
      await tx.auditEvent.create({
        data: { entityType: "OrgUnit", entityId: id, actorId: auth.user!.id, action: "UPDATED", details: { changedFields: Object.keys(data) } }
      });
      return updated;
    });
    return NextResponse.json({ data: unit });
  } catch {
    return NextResponse.json({ error: "Birim güncellenemedi." }, { status: 400 });
  }
}
