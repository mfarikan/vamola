import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const tasks = await prisma.approvalTask.findMany({
      where: { documentId: id },
      include: { assignee: true, responsibleUnit: true },
      orderBy: [{ sequence: "asc" }, { createdAt: "asc" }]
    });
    return NextResponse.json({ data: tasks });
  } catch {
    return NextResponse.json({ error: "Onay görevleri alınamadı." }, { status: 503 });
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await request.json();
    if (!body.responsibleUnitId && !body.assigneeId) {
      return NextResponse.json({ error: "Sorumlu birim veya atanmış kullanıcı belirtilmelidir." }, { status: 400 });
    }
    const task = await prisma.approvalTask.create({
      data: {
        documentId: id,
        responsibleUnitId: body.responsibleUnitId || null,
        assigneeId: body.assigneeId || null,
        sequence: Number.isInteger(body.sequence) ? body.sequence : 1,
        dueAt: body.dueAt ? new Date(body.dueAt) : null
      },
      include: { assignee: true, responsibleUnit: true }
    });
    await prisma.auditEvent.create({
      data: { entityType: "Document", entityId: id, action: "APPROVAL_TASK_CREATED", details: { taskId: task.id, responsibleUnitId: task.responsibleUnitId, assigneeId: task.assigneeId } }
    });
    return NextResponse.json({ data: task }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Onay görevi oluşturulamadı." }, { status: 400 });
  }
}
