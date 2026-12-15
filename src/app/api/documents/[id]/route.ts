import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const transitions: Record<string, string[]> = {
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
      if (key in body) data[key] = typeof body[key] === "string" ? body[key].trim() || null : body[key];
    }
    if ("ownerUnitId" in body) data.ownerUnitId = body.ownerUnitId || null;
    const updated = await prisma.document.update({ where: { id }, data: data as never });
    await prisma.auditEvent.create({
      data: { entityType: "Document", entityId: id, action: "UPDATED", actorId: body.actorId || null, details: { fields: Object.keys(data) } }
    });
    return NextResponse.json({ data: updated });
  } catch {
    return NextResponse.json({ error: "Kayıt güncellenemedi." }, { status: 400 });
  }
}
