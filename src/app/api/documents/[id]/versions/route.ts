import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, canEditDocument, canReadDocument } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  try {
    const { id } = await params;
    const documentAccess = await prisma.document.findUnique({ where: { id }, select: { ownerUnitId: true, confidentiality: true, accessGrants: { select: { userId: true, unitId: true } } } });
    if (!documentAccess) return NextResponse.json({ error: "Kayıt bulunamadı." }, { status: 404 });
    if (!canReadDocument(auth.user!, documentAccess.ownerUnitId, documentAccess.confidentiality, documentAccess.accessGrants)) return NextResponse.json({ error: "Bu kayda erişim yetkiniz yok." }, { status: 403 });
    if (!canEditDocument(auth.user!, documentAccess.ownerUnitId)) return NextResponse.json({ error: "Bu kayıt üzerinde işlem yetkiniz yok." }, { status: 403 });
    const body = await request.json();
    const document = await prisma.document.findUnique({ where: { id } });
    if (!document) return NextResponse.json({ error: "Doküman bulunamadı." }, { status: 404 });
    const versionLabel = typeof body.versionLabel === "string" ? body.versionLabel.trim() : "";
    if (!versionLabel) return NextResponse.json({ error: "Sürüm etiketi zorunludur." }, { status: 400 });
    if (body.fileUrl) {
      try {
        const url = new URL(body.fileUrl);
        if (!["http:", "https:"].includes(url.protocol)) throw new Error();
      } catch {
        return NextResponse.json({ error: "Dosya bağlantısı geçerli bir HTTP veya HTTPS adresi olmalıdır." }, { status: 400 });
      }
    }
    if (body.checksum && !/^[a-fA-F0-9]{64}$/.test(String(body.checksum))) {
      return NextResponse.json({ error: "Sağlama değeri SHA-256 biçiminde 64 onaltılık karakter olmalıdır." }, { status: 400 });
    }
    const version = await prisma.$transaction(async tx => {
      const created = await tx.documentVersion.create({
        data: {
          documentId: id, versionLabel,
          fileName: typeof body.fileName === "string" ? body.fileName.trim() || null : null,
          fileUrl: body.fileUrl || null,
          checksum: body.checksum || null,
          changeNote: typeof body.changeNote === "string" ? body.changeNote.trim() || null : null,
          createdBy: auth.user!.id
        }
      });
      await tx.document.update({ where: { id }, data: { currentVersion: versionLabel } });
      await tx.auditEvent.create({
        data: { entityType: "Document", entityId: id, action: "VERSION_CREATED", actorId: auth.user!.id, details: { versionLabel, fileName: body.fileName || null } }
      });
      return created;
    });
    return NextResponse.json({ data: version }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Sürüm eklenemedi. Aynı sürüm etiketi daha önce kullanılmış olabilir." }, { status: 409 });
  }
}
