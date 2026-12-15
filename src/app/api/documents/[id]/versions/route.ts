import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await request.json();
    const document = await prisma.document.findUnique({ where: { id } });
    if (!document) return NextResponse.json({ error: "Doküman bulunamadı." }, { status: 404 });
    const versionLabel = typeof body.versionLabel === "string" ? body.versionLabel.trim() : "";
    if (!versionLabel) return NextResponse.json({ error: "Sürüm etiketi zorunludur." }, { status: 400 });
    const version = await prisma.documentVersion.create({
      data: {
        documentId: id, versionLabel,
        fileName: body.fileName || null, fileUrl: body.fileUrl || null,
        checksum: body.checksum || null, changeNote: body.changeNote || null,
        createdBy: body.actorId || null
      }
    });
    await prisma.document.update({ where: { id }, data: { currentVersion: versionLabel } });
    await prisma.auditEvent.create({
      data: { entityType: "Document", entityId: id, action: "VERSION_CREATED", actorId: body.actorId || null, details: { versionLabel, fileName: body.fileName || null } }
    });
    return NextResponse.json({ data: version }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Sürüm eklenemedi. Aynı sürüm etiketi daha önce kullanılmış olabilir." }, { status: 409 });
  }
}
