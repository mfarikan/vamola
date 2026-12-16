import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!email || !password || email.length > 254 || password.length > 1024 || Buffer.byteLength(password, "utf8") > 72) {
      return NextResponse.json({ error: "E-posta veya parola hatalı." }, { status: 401 });
    }
    const user = await prisma.userAccount.findUnique({ where: { email } });
    const valid = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!user || !valid || !user.isActive) return NextResponse.json({ error: "E-posta veya parola hatalı." }, { status: 401 });
    await createSession(user.id);
    await prisma.auditEvent.create({ data: { entityType: "UserAccount", entityId: user.id, actorId: user.id, action: "SESSION_CREATED" } });
    return NextResponse.json({ data: { id: user.id, email: user.email, displayName: user.displayName, systemRole: user.systemRole } });
  } catch {
    return NextResponse.json({ error: "Oturum açılamadı." }, { status: 503 });
  }
}
