import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await request.json();
    const data: Record<string, unknown> = {};
    if (typeof body.name === "string") data.name = body.name.trim();
    if (typeof body.code === "string") data.code = body.code.trim();
    if (typeof body.parentId === "string" || body.parentId === null) data.parentId = body.parentId || null;
    if (typeof body.isActive === "boolean") {
      data.isActive = body.isActive;
      if (!body.isActive) data.validTo = new Date();
      else data.validTo = null;
    }
    const unit = await prisma.orgUnit.update({ where: { id }, data: data as never });
    return NextResponse.json({ data: unit });
  } catch {
    return NextResponse.json({ error: "Birim güncellenemedi." }, { status: 400 });
  }
}
