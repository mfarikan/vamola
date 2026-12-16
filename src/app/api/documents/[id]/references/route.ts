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
    const sourceTitle = typeof body.sourceTitle === "string" ? body.sourceTitle.trim() : "";
    if (!sourceTitle) return NextResponse.json({ error: "Kaynak başlığı zorunludur." }, { status: 400 });
    if (body.sourceUrl) {
      try {
        const url = new URL(body.sourceUrl);
        if (!["http:", "https:"].includes(url.protocol)) throw new Error();
      } catch {
        return NextResponse.json({ error: "Kaynak bağlantısı geçerli bir HTTP veya HTTPS adresi olmalıdır." }, { status: 400 });
      }
    }
    const reference = await prisma.$transaction(async tx => {
      const created = await tx.externalReference.create({
      data: {
        documentId: id, sourceTitle, issuer: body.issuer || null,
        sourceUrl: body.sourceUrl || null, sourceVersion: body.sourceVersion || null,
        sourceDate: body.sourceDate ? new Date(body.sourceDate) : null, note: body.note || null
      }
    });
      await tx.auditEvent.create({
        data: { entityType: "Document", entityId: id, actorId: auth.user!.id, action: "EXTERNAL_REFERENCE_ADDED", details: { sourceTitle, sourceUrl: body.sourceUrl || null } }
      });
      return created;
    });
    return NextResponse.json({ data: reference }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Dış kaynak referansı eklenemedi." }, { status: 400 });
  }
}
