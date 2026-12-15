import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await request.json();
    const before = await prisma.orgUnit.findUnique({ where: { id } });
    if (!before) return NextResponse.json({ error: "Birim bulunamadı." }, { status: 404 });
    const data: Record<string, unknown> = {};
    if (typeof body.name === "string") data.name = body.name.trim();
    if (typeof body.code === "string") data.code = body.code.trim();
    if (typeof body.parentId === "string" || body.parentId === null) data.parentId = body.parentId || null;
    if (typeof body.isActive === "boolean") {
      data.isActive = body.isActive;
      data.validTo = body.isActive ? null : new Date();
    }
    const unit = await prisma.$transaction(async tx => {
      const updated = await tx.orgUnit.update({ where: { id }, data: data as never });
      await tx.orgUnitHistory.create({
        data: {
          unitId: id,
          action: body.isActive === false ? "DEACTIVATED" : body.isActive === true ? "REACTIVATED" : "UPDATED",
          oldName: before.name, newName: updated.name,
          oldCode: before.code, newCode: updated.code,
          oldParentId: before.parentId, newParentId: updated.parentId,
          note: typeof body.note === "string" ? body.note : null
        }
      });
      await tx.auditEvent.create({
        data: { entityType: "OrgUnit", entityId: id, action: "UPDATED", details: { changedFields: Object.keys(data) } }
      });
      return updated;
    });
    return NextResponse.json({ data: unit });
  } catch {
    return NextResponse.json({ error: "Birim güncellenemedi." }, { status: 400 });
  }
}
