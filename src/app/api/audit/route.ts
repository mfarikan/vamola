import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, hasSystemRole, canReadDocument } from "@/lib/auth";

export const runtime = "nodejs";

const allowedActions = new Set([
  "CREATED", "UPDATED", "STATUS_CHANGED", "VERSION_ADDED", "REFERENCE_ADDED",
  "APPROVAL_TASK_CREATED", "APPROVAL_DECIDED", "RETENTION_EVENT_CREATED",
  "UNIT_CREATED", "UNIT_UPDATED", "UNIT_DEACTIVATED", "UNIT_REACTIVATED",
  "LEGACY_IMPORT_CREATED"
]);

export async function GET(request: NextRequest) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  if (!hasSystemRole(auth.user!, ["GOVERNANCE_ADMIN"])) return NextResponse.json({ error: "Denetim kayıtlarına erişim için yönetim yetkisi gerekir." }, { status: 403 });
  try {
    const params = request.nextUrl.searchParams;
    const page = Math.max(1, Math.min(10000, Number(params.get("page") || 1)));
    const pageSize = Math.max(10, Math.min(100, Number(params.get("pageSize") || 50)));
    if (!Number.isSafeInteger(page) || !Number.isSafeInteger(pageSize)) {
      return NextResponse.json({ error: "Sayfalama parametreleri geçersiz." }, { status: 400 });
    }

    const action = params.get("action")?.trim() || "";
    const entityType = params.get("entityType")?.trim() || "";
    const entityId = params.get("entityId")?.trim() || "";
    const fromValue = params.get("from") || "";
    const toValue = params.get("to") || "";
    if (action && action.length > 80) return NextResponse.json({ error: "İşlem filtresi çok uzun." }, { status: 400 });
    if (entityType && entityType.length > 80) return NextResponse.json({ error: "Kayıt türü filtresi çok uzun." }, { status: 400 });
    if (entityId && entityId.length > 128) return NextResponse.json({ error: "Kayıt kimliği filtresi çok uzun." }, { status: 400 });

    const from = fromValue ? new Date(fromValue) : null;
    const to = toValue ? new Date(toValue) : null;
    if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) {
      return NextResponse.json({ error: "Tarih filtresi geçersiz." }, { status: 400 });
    }
    if (from && to && from > to) return NextResponse.json({ error: "Başlangıç tarihi bitiş tarihinden sonra olamaz." }, { status: 400 });

    const grantSubjects = [
      { userId: auth.user!.id },
      ...(auth.user!.memberships.length ? [{ unitId: { in: auth.user!.memberships.map(m => m.unitId) } }] : [])
    ];
    const candidateDocuments = await prisma.document.findMany({
      where: {
        OR: [
          { confidentiality: { notIn: ["CONFIDENTIAL", "RESTRICTED"] } },
          { accessGrants: { some: { OR: grantSubjects } } }
        ]
      },
      select: {
        id: true, ownerUnitId: true, confidentiality: true,
        accessGrants: { select: { userId: true, unitId: true } }
      }
    });
    const readableDocumentIds = candidateDocuments
      .filter(document => canReadDocument(auth.user!, document.ownerUnitId, document.confidentiality, document.accessGrants))
      .map(document => document.id);

    const where = {
      ...(action ? { action } : {}),
      ...(entityType ? { entityType } : {}),
      ...(entityId ? { entityId } : {}),
      OR: [
        { entityType: { not: "Document" } },
        { entityType: "Document", entityId: { in: readableDocumentIds } }
      ],
      ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {})
    };
    const [events, total] = await prisma.$transaction([
      prisma.auditEvent.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize
      }),
      prisma.auditEvent.count({ where })
    ]);

    const documentIds = [...new Set(events.filter(event => event.entityType === "Document").map(event => event.entityId))];
    const documents = documentIds.length ? await prisma.document.findMany({
      where: { id: { in: documentIds } },
      select: { id: true, title: true, recordNumber: true, legacyId: true }
    }) : [];
    const documentMap = new Map(documents.map(document => [document.id, document]));

    return NextResponse.json({
      data: events.map(event => ({
        ...event,
        document: event.entityType === "Document" ? documentMap.get(event.entityId) || null : null
      })),
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) }
    });
  } catch {
    return NextResponse.json({ error: "Denetim kayıtları alınamadı." }, { status: 503 });
  }
}
