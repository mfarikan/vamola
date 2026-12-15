import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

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
  try {
    const { id } = await params;
    const document = await prisma.document.findUnique({
      where: { id },
      include: {
        ownerUnit: true,
        versions: { orderBy: { createdAt: "desc" } },
        externalReferences: { orderBy: { createdAt: "desc" } },
        retentionEvents: { orderBy: { createdAt: "desc" } }
      }
    });
    if (!document) return NextResponse.json({ error: "Kayıt bulunamadı." }, { status: 404 });
    return NextResponse.json({ data: document });
  } catch {
    return NextResponse.json({ error: "Kayıt alınamadı." }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await request.json();
    const current = await prisma.document.findUnique({ where: { id } });
    if (!current) return NextResponse.json({ error: "Kayıt bulunamadı." }, { status: 404 });

    if (body.action === "TRANSITION") {
      const nextStatus = String(body.status || "");
      if (!transitions[current.status]?.includes(nextStatus)) {
        return NextResponse.json({ error: `${current.status} durumundan ${nextStatus} durumuna geçişe izin verilmiyor.` }, { status: 409 });
      }
      const updated = await prisma.document.update({ where: { id }, data: { status: nextStatus as never } });
      await prisma.auditEvent.create({
        data: { entityType: "Document", entityId: id, action: "STATUS_CHANGED", actorId: body.actorId || null, details: { from: current.status, to: nextStatus, note: body.note || null } }
      });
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
      if (body.ownerUnitId && typeof body.ownerUnitId !== "string") {
        return NextResponse.json({ error: "Sorumlu birim seçimi geçersiz." }, { status: 400 });
      }
      if (body.ownerUnitId) {
        const unit = await prisma.orgUnit.findFirst({ where: { id: body.ownerUnitId, isActive: true }, select: { id: true } });
        if (!unit) return NextResponse.json({ error: "Seçilen sorumlu birim bulunamadı veya aktif değil." }, { status: 400 });
      }
      data.ownerUnitId = body.ownerUnitId || null;
    }
    if ("confidentiality" in data && !["PUBLIC", "INTERNAL", "CONFIDENTIAL", "RESTRICTED"].includes(String(data.confidentiality))) {
      return NextResponse.json({ error: "Gizlilik seviyesi geçersiz." }, { status: 400 });
    }
    if (Object.keys(data).length === 0) return NextResponse.json({ error: "Güncellenecek alan bulunamadı." }, { status: 400 });
    const updated = await prisma.document.update({ where: { id }, data: data as never });
    await prisma.auditEvent.create({
      data: { entityType: "Document", entityId: id, action: "UPDATED", actorId: body.actorId || null, details: { fields: Object.keys(data) } }
    });
    return NextResponse.json({ data: updated });
  } catch {
    return NextResponse.json({ error: "Kayıt güncellenemedi." }, { status: 400 });
  }
}
