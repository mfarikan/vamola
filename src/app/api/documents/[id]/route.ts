import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, canReadDocument, canEditDocument, canReviewDocument, canRemoveDocumentOwner } from "@/lib/auth";

export const runtime = "nodejs";

const transitions: Record<string, string[]> = {
  PLANNED: ["DRAFT"],
  DRAFT: ["IN_REVIEW"],
  IN_REVIEW: ["DRAFT", "APPROVED"],
  APPROVED: ["PUBLISHED", "IN_REVIEW"],
  PUBLISHED: ["SUPERSEDED", "ARCHIVED", "WITHDRAWN"],
  SUPERSEDED: ["ARCHIVED"],
  ARCHIVED: [],
  WITHDRAWN: []
};

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  try {
    const { id } = await params;
    const document = await prisma.document.findUnique({
      where: { id },
      include: {
        ownerUnit: true,
        versions: { orderBy: { createdAt: "desc" } },
        externalReferences: { orderBy: { createdAt: "desc" } },
        retentionEvents: { orderBy: { createdAt: "desc" } },
        accessGrants: { select: { userId: true, unitId: true } }
      }
    });
    if (!document) return NextResponse.json({ error: "Kayıt bulunamadı." }, { status: 404 });
    if (!canReadDocument(auth.user!, document.ownerUnitId, document.confidentiality, document.accessGrants)) return NextResponse.json({ error: "Bu kaydı görüntüleme yetkiniz yok." }, { status: 403 });
    const { accessGrants: _accessGrants, ...safeDocument } = document;
    return NextResponse.json({ data: safeDocument });
  } catch {
    return NextResponse.json({ error: "Kayıt alınamadı." }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  try {
    const { id } = await params;
    const body = await request.json();
    const current = await prisma.document.findUnique({ where: { id }, include: { accessGrants: { select: { userId: true, unitId: true } } } });
    if (!current) return NextResponse.json({ error: "Kayıt bulunamadı." }, { status: 404 });
    if (!canReadDocument(auth.user!, current.ownerUnitId, current.confidentiality, current.accessGrants)) return NextResponse.json({ error: "Bu kayda erişim yetkiniz yok." }, { status: 403 });
    if (!canEditDocument(auth.user!, current.ownerUnitId)) return NextResponse.json({ error: "Bu kaydı düzenleme yetkiniz yok." }, { status: 403 });

    if (body.action === "TRANSITION") {
      const nextStatus = String(body.status || "");
      if (nextStatus === "APPROVED" && !canReviewDocument(auth.user!, current.ownerUnitId)) return NextResponse.json({ error: "Onay yetkiniz yok." }, { status: 403 });
      if (!transitions[current.status]?.includes(nextStatus)) {
        return NextResponse.json({ error: `${current.status} durumundan ${nextStatus} durumuna geçişe izin verilmiyor.` }, { status: 409 });
      }
      const updated = await prisma.$transaction(async tx => {
        const changed = await tx.document.updateMany({
          where: { id, status: current.status },
          data: { status: nextStatus as never }
        });
        if (changed.count !== 1) throw new Error("DOCUMENT_STATE_CONFLICT");
        const result = await tx.document.findUniqueOrThrow({ where: { id } });
        await tx.auditEvent.create({
          data: { entityType: "Document", entityId: id, actorId: auth.user!.id, action: "STATUS_CHANGED", details: { from: current.status, to: nextStatus, note: typeof body.note === "string" ? body.note.trim().slice(0, 4000) || null : null } }
        });
        return result;
      }, { isolationLevel: "Serializable" });
      return NextResponse.json({ data: updated });
    }

    const data: Record<string, unknown> = {};
    for (const key of ["title", "documentType", "documentCode", "decimalFolderCode", "subfolderName", "description", "confidentiality"]) {
      if (!(key in body)) continue;
      if (typeof body[key] !== "string" && body[key] !== null) {
        return NextResponse.json({ error: `${key} alanı metin olmalıdır.` }, { status: 400 });
      }
      const value = typeof body[key] === "string" ? body[key].trim() : "";
      if ((key === "title" || key === "documentType") && !value) {
        return NextResponse.json({ error: "Doküman adı ve türü boş bırakılamaz." }, { status: 400 });
      }
      if (key === "title" || key === "documentType") data[key] = value;
      else data[key] = value || null;
    }
    if ("ownerUnitId" in body) {
      if (body.ownerUnitId !== null && typeof body.ownerUnitId !== "string") {
        return NextResponse.json({ error: "Sorumlu birim seçimi geçersiz." }, { status: 400 });
      }
      const nextOwnerUnitId = typeof body.ownerUnitId === "string" && body.ownerUnitId ? body.ownerUnitId : null;
      const globalOwnerAdministrator = canRemoveDocumentOwner(auth.user!);
      if (!nextOwnerUnitId && current.ownerUnitId && !globalOwnerAdministrator) {
        return NextResponse.json({ error: "Sorumlu birim atamasını yalnızca sistem veya yönetişim yöneticisi kaldırabilir." }, { status: 403 });
      }
      if (nextOwnerUnitId && !canEditDocument(auth.user!, nextOwnerUnitId)) return NextResponse.json({ error: "Dokümanı hedef birime taşıma yetkiniz yok." }, { status: 403 });
      if (nextOwnerUnitId) {
        const unit = await prisma.orgUnit.findFirst({ where: { id: body.ownerUnitId, isActive: true }, select: { id: true } });
        if (!unit) return NextResponse.json({ error: "Seçilen sorumlu birim bulunamadı veya aktif değil." }, { status: 400 });
      }
      data.ownerUnitId = nextOwnerUnitId;
    }
    if ("confidentiality" in data) {
      if (!["PUBLIC", "INTERNAL", "CONFIDENTIAL", "RESTRICTED"].includes(String(data.confidentiality))) {
        return NextResponse.json({ error: "Gizlilik seviyesi geçersiz." }, { status: 400 });
      }
      if (["CONFIDENTIAL", "RESTRICTED"].includes(String(data.confidentiality)) && auth.user!.systemRole !== "GOVERNANCE_ADMIN") {
        return NextResponse.json({ error: "CONFIDENTIAL ve RESTRICTED sınıflarına geçiş yalnızca yönetişim yöneticisi tarafından yapılabilir." }, { status: 403 });
      }
    }
    if (Object.keys(data).length === 0) return NextResponse.json({ error: "Güncellenecek alan bulunamadı." }, { status: 400 });

    const updated = await prisma.$transaction(async tx => {
      const result = await tx.document.update({ where: { id }, data: data as never });
      await tx.auditEvent.create({
        data: { entityType: "Document", entityId: id, actorId: auth.user!.id, action: "UPDATED", details: { fields: Object.keys(data) } }
      });
      return result;
    });
    return NextResponse.json({ data: updated });
  } catch (error) {
    if (error instanceof Error && error.message === "DOCUMENT_STATE_CONFLICT") {
      return NextResponse.json({ error: "Doküman durumu başka bir işlem tarafından değiştirildi. Kaydı yenileyip tekrar deneyin." }, { status: 409 });
    }
    return NextResponse.json({ error: "Kayıt güncellenemedi." }, { status: 400 });
  }
}
