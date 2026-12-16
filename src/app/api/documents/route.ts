import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, canEditDocument } from "@/lib/auth";
import { randomUUID } from "node:crypto";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  try {
    const q = request.nextUrl.searchParams.get("q")?.trim();
    const status = request.nextUrl.searchParams.get("status");
    const documents = await prisma.document.findMany({
      where: {
        ...(q ? { OR: [
          { title: { contains: q, mode: "insensitive" } },
          { recordNumber: { contains: q, mode: "insensitive" } },
          { legacyId: { contains: q, mode: "insensitive" } },
          { legacyDocumentCode: { contains: q, mode: "insensitive" } },
          { documentCode: { contains: q, mode: "insensitive" } }
        ] } : {}),
        ...(status ? { status: status as never } : {}),
        AND: [{
          OR: [
            {
              confidentiality: { notIn: ["CONFIDENTIAL", "RESTRICTED"] },
              ...(auth.user!.systemRole === "ADMIN" || auth.user!.systemRole === "GOVERNANCE_ADMIN"
                ? {}
                : { OR: [{ confidentiality: "PUBLIC" }, { ownerUnitId: { in: auth.user!.memberships.map(m => m.unitId) } }] })
            },
            {
              confidentiality: { in: ["CONFIDENTIAL", "RESTRICTED"] },
              accessGrants: { some: { OR: [
                { userId: auth.user!.id },
                { unitId: { in: auth.user!.memberships.map(m => m.unitId) } }
              ] } }
            }
          ]
        }]
      },
      include: { ownerUnit: true, versions: { orderBy: { createdAt: "desc" }, take: 1 } },
      orderBy: { updatedAt: "desc" },
      take: 200
    });
    return NextResponse.json({ data: documents });
  } catch {
    return NextResponse.json({ error: "Doküman kayıtları alınamadı. Veritabanı bağlantısını kontrol edin." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  try {
    const body = await request.json();
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const documentType = typeof body.documentType === "string" ? body.documentType.trim() : "";
    if (!title || !documentType) return NextResponse.json({ error: "Doküman adı ve türü zorunludur." }, { status: 400 });

    if (!canEditDocument(auth.user!, typeof body.ownerUnitId === "string" ? body.ownerUnitId : null)) return NextResponse.json({ error: "Bu birimde doküman oluşturma yetkiniz yok." }, { status: 403 });
    if (body.ownerUnitId) {
      const owner = await prisma.orgUnit.findFirst({ where: { id: body.ownerUnitId, isActive: true }, select: { id: true } });
      if (!owner) return NextResponse.json({ error: "Seçilen sorumlu birim bulunamadı veya aktif değil." }, { status: 400 });
    }
    const document = await prisma.document.create({
      data: {
        recordNumber: `VAM-REC-${randomUUID().slice(0, 12).toUpperCase()}`,
        title, documentType,
        documentCode: body.documentCode?.trim() || null,
        decimalFolderCode: body.decimalFolderCode?.trim() || null,
        subfolderName: body.subfolderName?.trim() || null,
        ownerUnitId: body.ownerUnitId || null,
        description: body.description?.trim() || null
      },
      include: { ownerUnit: true }
    });
    await prisma.auditEvent.create({
      data: { entityType: "Document", entityId: document.id, actorId: auth.user!.id, action: "CREATED", details: { recordNumber: document.recordNumber } }
    });
    return NextResponse.json({ data: document }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Doküman kaydı oluşturulamadı. Birim ve veritabanı bilgilerini kontrol edin." }, { status: 503 });
  }
}
