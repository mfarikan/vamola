import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, canReadDocument, canEditDocument } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  try {
    const { id } = await params;
    const documentAccess = await prisma.document.findUnique({ where: { id }, select: { ownerUnitId: true, confidentiality: true, accessGrants: { select: { userId: true, unitId: true } } } });
    if (!documentAccess) return NextResponse.json({ error: "Kayıt bulunamadı." }, { status: 404 });
    if (!canReadDocument(auth.user!, documentAccess.ownerUnitId, documentAccess.confidentiality, documentAccess.accessGrants)) return NextResponse.json({ error: "Bu kaydı görüntüleme yetkiniz yok." }, { status: 403 });
    const document = await prisma.document.findUnique({ where: { id }, select: { id: true } });
    if (!document) return NextResponse.json({ error: "Kayıt bulunamadı." }, { status: 404 });
    const events = await prisma.retentionEvent.findMany({
      where: { documentId: id },
      orderBy: { createdAt: "desc" }
    });
    return NextResponse.json({ data: events });
  } catch {
    return NextResponse.json({ error: "Saklama kayıtları alınamadı." }, { status: 503 });
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  try {
    const { id } = await params;
    const body = await request.json();
    const category = typeof body.category === "string" ? body.category.trim() : "";
    const parseDate = (value: unknown) => {
      if (!value) return null;
      const parsed = new Date(String(value));
      return Number.isNaN(parsed.getTime()) ? undefined : parsed;
    };
    const triggerDate = parseDate(body.triggerDate);
    const reviewDate = parseDate(body.reviewDate);
    if (triggerDate === undefined || reviewDate === undefined) {
      return NextResponse.json({ error: "Tarih alanları geçerli bir tarih olmalıdır." }, { status: 400 });
    }
    if (!category) return NextResponse.json({ error: "Saklama kategorisi belirtilmelidir." }, { status: 400 });
    const document = await prisma.document.findUnique({ where: { id }, select: { id: true, ownerUnitId: true, confidentiality: true, accessGrants: { select: { userId: true, unitId: true } } } });
    if (document && !canReadDocument(auth.user!, document.ownerUnitId, document.confidentiality, document.accessGrants)) return NextResponse.json({ error: "Bu kayda erişim yetkiniz yok." }, { status: 403 });
    if (document && !canEditDocument(auth.user!, document.ownerUnitId)) return NextResponse.json({ error: "Saklama kaydı oluşturma yetkiniz yok." }, { status: 403 });
    if (!document) return NextResponse.json({ error: "Kayıt bulunamadı." }, { status: 404 });
    const event = await prisma.$transaction(async tx => {
      const created = await tx.retentionEvent.create({
      data: {
        documentId: id,
        category,
        triggerDate,
        reviewDate,
        disposition: typeof body.disposition === "string" ? body.disposition.trim() || null : null,
        decision: typeof body.decision === "string" ? body.decision.trim() || null : null,
        decidedBy: body.decision ? auth.user!.id : null
      }
    });
      await tx.auditEvent.create({
        data: { entityType: "Document", entityId: id, actorId: auth.user!.id, action: "RETENTION_EVENT_CREATED", details: { retentionEventId: created.id, category } }
      });
      return created;
    });
    return NextResponse.json({ data: event }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Saklama kaydı oluşturulamadı." }, { status: 400 });
  }
}
