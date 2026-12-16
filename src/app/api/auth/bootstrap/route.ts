import { timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

function secretMatches(provided: string, expected: string) {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  try {
    const expected = process.env.BOOTSTRAP_SECRET;
    const provided = request.headers.get("x-bootstrap-secret") || "";
    if (!expected || expected.length < 32 || !secretMatches(provided, expected)) {
      return NextResponse.json({ error: "İlk yönetici kurulumu yetkilendirilemedi." }, { status: 403 });
    }
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !displayName || displayName.length > 120 || password.length < 12 || password.length > 128 || Buffer.byteLength(password, "utf8") > 72) {
      return NextResponse.json({ error: "Geçerli e-posta, ad ve en az 12 karakterli parola gereklidir." }, { status: 400 });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.$transaction(async tx => {
      if (await tx.userAccount.count() !== 0) throw new Error("BOOTSTRAP_CLOSED");
      const created = await tx.userAccount.create({ data: { email, displayName, passwordHash, systemRole: "ADMIN" } });
      await tx.auditEvent.create({ data: { entityType: "UserAccount", entityId: created.id, actorId: created.id, action: "BOOTSTRAP_ADMIN_CREATED" } });
      return created;
    }, { isolationLevel: "Serializable" });
    return NextResponse.json({ data: { id: user.id, email: user.email, displayName: user.displayName, systemRole: user.systemRole } }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "BOOTSTRAP_CLOSED") return NextResponse.json({ error: "İlk yönetici hesabı zaten oluşturulmuş." }, { status: 409 });
    return NextResponse.json({ error: "İlk yönetici hesabı oluşturulamadı." }, { status: 503 });
  }
}
