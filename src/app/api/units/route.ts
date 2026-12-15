import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const includeInactive = new URL(request.url).searchParams.get("includeInactive") === "true";
    const units = await prisma.orgUnit.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ parentId: "asc" }, { name: "asc" }]
    });
    return NextResponse.json({ data: units });
  } catch {
    return NextResponse.json({ error: "Birimler alınamadı. Önce veritabanını yapılandırın." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const code = typeof body.code === "string" ? body.code.trim() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!code || !name) return NextResponse.json({ error: "Birim kodu ve adı zorunludur." }, { status: 400 });
    const unit = await prisma.orgUnit.create({ data: { code, name, parentId: body.parentId || null } });
    await prisma.auditEvent.create({ data: { entityType: "OrgUnit", entityId: unit.id, action: "CREATED", details: { code, name } } });
    return NextResponse.json({ data: unit }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Birim oluşturulamadı. Birim kodunun benzersiz olduğunu kontrol edin." }, { status: 409 });
  }
}
