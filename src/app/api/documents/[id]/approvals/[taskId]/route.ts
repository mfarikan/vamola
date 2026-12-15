import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; taskId: string }> }) {
  try {
    const { id, taskId } = await params;
    const body = await request.json();
    const state = body.state;
    if (!["APPROVED", "REJECTED", "CANCELLED"].includes(state)) {
      return NextResponse.json({ error: "Geçersiz karar." }, { status: 400 });
    }
    const task = await prisma.approvalTask.findFirst({ where: { id: taskId, documentId: id } });
    if (!task) return NextResponse.json({ error: "Onay görevi bulunamadı." }, { status: 404 });
    if (task.state !== "PENDING") return NextResponse.json({ error: "Bu görev için daha önce karar verilmiş." }, { status: 409 });
    if (state === "APPROVED") {
      const unresolvedEarlier = await prisma.approvalTask.count({
        where: { documentId: id, sequence: { lt: task.sequence }, state: { not: "APPROVED" } }
      });
      if (unresolvedEarlier > 0) return NextResponse.json({ error: "Önceki onay adımları tamamlanmadan bu görev onaylanamaz." }, { status: 409 });
    }
    const updated = await prisma.$transaction(async tx => {
      const changed = await tx.approvalTask.updateMany({
        where: { id: taskId, documentId: id, state: "PENDING" },
        data: { state, decisionNote: typeof body.decisionNote === "string" ? body.decisionNote.trim() || null : null, decidedAt: new Date() }
      });
      if (changed.count !== 1) throw new Error("APPROVAL_ALREADY_DECIDED");
      const result = await tx.approvalTask.findUniqueOrThrow({ where: { id: taskId } });
      await tx.auditEvent.create({
        data: { entityType: "Document", entityId: id, action: "APPROVAL_DECIDED", actorId: body.actorId || null, details: { taskId, state, decisionNote: body.decisionNote || null } }
      });
      return result;
    });
    return NextResponse.json({ data: updated });
  } catch {
    return NextResponse.json({ error: "Karar kaydedilemedi." }, { status: 400 });
  }
}
