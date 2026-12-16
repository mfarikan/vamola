import { NextResponse } from "next/server";
import { clearSession, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST() {
  try {
    const user = await getSession();
    await clearSession();
    if (user) await prisma.auditEvent.create({ data: { entityType: "UserAccount", entityId: user.id, actorId: user.id, action: "SESSION_REVOKED" } });
    return NextResponse.json({ data: { signedOut: true } });
  } catch {
    return NextResponse.json({ error: "Oturum kapatılamadı." }, { status: 503 });
  }
}
