import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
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
  try {
    const { id } = await params;
    const body = await request.json();
    const category = typeof body.category === "string" ? body.category.trim() : "";
    if (!category) return NextResponse.json({ error: "Saklama kategorisi belirtilmelidir." }, { status: 400 });
    const document = await prisma.document.findUnique({ where: { id }, select: { id: true } });
    if (!document) return NextResponse.json({ error: "Kayıt bulunamadı." }, { status: 404 });
    const event = await prisma.retentionEvent.create({
      data: {
        documentId: id,
        category,
        triggerDate: body.triggerDate ? new Date(body.triggerDate) : null,
        reviewDate: body.reviewDate ? new Date(body.reviewDate) : null,
        disposition: typeof body.disposition === "string" ? body.disposition.trim() || null : null,
        decision: typeof body.decision === "string" ? body.decision.trim() || null : null,
        decidedBy: typeof body.decidedBy === "string" ? body.decidedBy.trim() || null : null
      }
    });
    await prisma.auditEvent.create({
      data: { entityType: "Document", entityId: id, action: "RETENTION_EVENT_CREATED", details: { retentionEventId: event.id, category } }
    });
    return NextResponse.json({ data: event }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Saklama kaydı oluşturulamadı." }, { status: 400 });
  }
}
