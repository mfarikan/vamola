import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, canReadDocument } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  try {
    const { id } = await params;
    const document = await prisma.document.findUnique({ where: { id }, select: { id: true, ownerUnitId: true, confidentiality: true, accessGrants: { select: { userId: true, unitId: true } } } });
    if (!document) return NextResponse.json({ error: "Kayıt bulunamadı." }, { status: 404 });
    if (!canReadDocument(auth.user!, document.ownerUnitId, document.confidentiality, document.accessGrants)) return NextResponse.json({ error: "Bu kaydın işlem geçmişini görüntüleme yetkiniz yok." }, { status: 403 });
    const events = await prisma.auditEvent.findMany({
      where: { entityType: "Document", entityId: id },
      orderBy: { createdAt: "desc" },
      take: 100
    });
    return NextResponse.json({ data: events });
  } catch {
    return NextResponse.json({ error: "İşlem geçmişi alınamadı." }, { status: 503 });
  }
}
