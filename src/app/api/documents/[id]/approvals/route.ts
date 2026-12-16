import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, canReadDocument, canReviewDocument } from "@/lib/auth";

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
    const tasks = await prisma.approvalTask.findMany({
      where: { documentId: id },
      include: { assignee: { select: { id: true, email: true, displayName: true, isActive: true } }, responsibleUnit: true },
      orderBy: [{ sequence: "asc" }, { createdAt: "asc" }]
    });
    return NextResponse.json({ data: tasks });
  } catch {
    return NextResponse.json({ error: "Onay görevleri alınamadı." }, { status: 503 });
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  try {
    const { id } = await params;
    const body = await request.json();
    const sequence = body.sequence === undefined ? 1 : Number(body.sequence);
    if (!Number.isSafeInteger(sequence) || sequence < 1) {
      return NextResponse.json({ error: "İş akışı sırası pozitif bir tam sayı olmalıdır." }, { status: 400 });
    }
    if (typeof body.responsibleUnitId !== "string" || !body.responsibleUnitId) {
      return NextResponse.json({ error: "Her onay görevi için sorumlu organizasyon birimi belirtilmelidir." }, { status: 400 });
    }

    const document = await prisma.document.findUnique({ where: { id }, select: { id: true, ownerUnitId: true, confidentiality: true, accessGrants: { select: { userId: true, unitId: true } } } });
    if (document && !canReadDocument(auth.user!, document.ownerUnitId, document.confidentiality, document.accessGrants)) return NextResponse.json({ error: "Bu kayda erişim yetkiniz yok." }, { status: 403 });
    if (document && !canReviewDocument(auth.user!, document.ownerUnitId)) return NextResponse.json({ error: "Onay görevi oluşturma yetkiniz yok." }, { status: 403 });
    if (!document) return NextResponse.json({ error: "Kayıt bulunamadı." }, { status: 404 });

    if (body.responsibleUnitId) {
      const unit = await prisma.orgUnit.findFirst({ where: { id: body.responsibleUnitId, isActive: true }, select: { id: true } });
      if (!unit) return NextResponse.json({ error: "Sorumlu birim bulunamadı veya aktif değil." }, { status: 400 });
    }
    if (body.assigneeId) {
      const now = new Date();
      const assignee = await prisma.userAccount.findFirst({ where: { id: body.assigneeId, isActive: true }, select: { id: true, memberships: { where: { unitId: body.responsibleUnitId, role: { in: ["UNIT_MANAGER", "REVIEWER"] }, validFrom: { lte: now }, OR: [{ validTo: null }, { validTo: { gt: now } }], unit: { isActive: true } }, select: { id: true } } } });
      if (!assignee) return NextResponse.json({ error: "Atanan kullanıcı bulunamadı veya aktif değil." }, { status: 400 });
      if (!assignee.memberships.length) return NextResponse.json({ error: "Atanan kullanıcının sorumlu birimde etkin inceleme/onay yetkili üyeliği bulunmalıdır." }, { status: 400 });
    }

    const task = await prisma.$transaction(async tx => {
      const created = await tx.approvalTask.create({
        data: {
          documentId: id,
          responsibleUnitId: body.responsibleUnitId || null,
          assigneeId: body.assigneeId || null,
          sequence,
          dueAt: body.dueAt ? new Date(body.dueAt) : null
        },
        include: { assignee: true, responsibleUnit: true }
      });
      await tx.auditEvent.create({
        data: { entityType: "Document", entityId: id, actorId: auth.user!.id, action: "APPROVAL_TASK_CREATED", details: { taskId: created.id, responsibleUnitId: created.responsibleUnitId, assigneeId: created.assigneeId, sequence: created.sequence } }
      });
      return created;
    });
    return NextResponse.json({ data: task }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Onay görevi oluşturulamadı." }, { status: 400 });
  }
}
