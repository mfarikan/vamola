import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await getSession();
    if (!user) return NextResponse.json({ data: null }, { status: 401 });
    return NextResponse.json({ data: { id: user.id, email: user.email, displayName: user.displayName, systemRole: user.systemRole, memberships: user.memberships } });
  } catch {
    return NextResponse.json({ error: "Oturum doğrulanamadı." }, { status: 503 });
  }
}
