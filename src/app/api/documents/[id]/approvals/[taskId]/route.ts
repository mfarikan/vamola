import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, canReviewDocument } from "@/lib/auth";

export const runtime = "nodejs";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; taskId: string }> }) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  try {
    const { id, taskId } = await params;
    const body = await request.json();
    const state = body.state;
    if (!["APPROVED", "REJECTED", "CANCELLED"].includes(state)) {
      return NextResponse.json({ error: "Geçersiz karar." }, { status: 400 });
    }
    const note = typeof body.decisionNote === "string" ? body.decisionNote.trim().slice(0, 4000) || null : null;

    const updated = await prisma.$transaction(async tx => {
      const task = await tx.approvalTask.findFirst({ where: { id: taskId, documentId: id } });
      if (!task) throw new Error("APPROVAL_TASK_NOT_FOUND");
      if (task.state !== "PENDING") throw new Error("APPROVAL_ALREADY_DECIDED");
      const document = await tx.document.findUnique({ where: { id }, select: { ownerUnitId: true } });
      if (!document) throw new Error("APPROVAL_FORBIDDEN");
      const globalReviewer = auth.user!.systemRole === "ADMIN" || auth.user!.systemRole === "GOVERNANCE_ADMIN";
      const assignedReviewer = task.assigneeId === auth.user!.id;
      const unitReviewer = !!task.responsibleUnitId && auth.user!.memberships.some(m => m.unitId === task.responsibleUnitId && ["UNIT_MANAGER", "REVIEWER"].includes(m.role));
      const fallbackReviewer = !task.assigneeId && !task.responsibleUnitId && canReviewDocument(auth.user!, document.ownerUnitId);
      if (!globalReviewer && !(task.assigneeId ? assignedReviewer : task.responsibleUnitId ? unitReviewer : fallbackReviewer)) throw new Error("APPROVAL_FORBIDDEN");

      if (state === "APPROVED") {
        const unresolvedEarlier = await tx.approvalTask.count({
          where: { documentId: id, sequence: { lt: task.sequence }, state: { not: "APPROVED" } }
        });
        if (unresolvedEarlier > 0) throw new Error("APPROVAL_SEQUENCE_BLOCKED");
      }

      const changed = await tx.approvalTask.updateMany({
        where: { id: taskId, documentId: id, state: "PENDING" },
        data: { state, decisionNote: note, decidedAt: new Date() }
      });
      if (changed.count !== 1) throw new Error("APPROVAL_ALREADY_DECIDED");

      const result = await tx.approvalTask.findUniqueOrThrow({ where: { id: taskId } });
      await tx.auditEvent.create({
        data: { entityType: "Document", entityId: id, actorId: auth.user!.id, action: "APPROVAL_DECIDED", details: { taskId, state, decisionNote: note } }
      });
      return result;
    }, { isolationLevel: "Serializable" });

    return NextResponse.json({ data: updated });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "APPROVAL_FORBIDDEN") return NextResponse.json({ error: "Bu onay görevinde karar verme yetkiniz yok." }, { status: 403 });
    if (code === "APPROVAL_TASK_NOT_FOUND") return NextResponse.json({ error: "Onay görevi bulunamadı." }, { status: 404 });
    if (code === "APPROVAL_ALREADY_DECIDED") return NextResponse.json({ error: "Bu görev için daha önce karar verilmiş." }, { status: 409 });
    if (code === "APPROVAL_SEQUENCE_BLOCKED") return NextResponse.json({ error: "Önceki onay adımları tamamlanmadan bu görev onaylanamaz." }, { status: 409 });
    return NextResponse.json({ error: "Karar kaydedilemedi. İşlem eşzamanlı bir değişiklik nedeniyle tamamlanamamış olabilir." }, { status: 409 });
  }
}
