import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, hasSystemRole, canReadDocument } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  if (!hasSystemRole(auth.user!, ["GOVERNANCE_ADMIN"])) return NextResponse.json({ error: "Denetim kayıtlarına erişim için yönetim yetkisi gerekir." }, { status: 403 });
  try {
    const { id } = await params;
    const document = await prisma.document.findUnique({ where: { id }, select: { id: true } });
    if (!document) return NextResponse.json({ error: "Kayıt bulunamadı." }, { status: 404 });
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
