import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, canManageDocumentAccess } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  if (!canManageDocumentAccess(auth.user!)) {
    return NextResponse.json({ error: "Gizlilik erişim yönetimi yalnızca GOVERNANCE_ADMIN rolüne açıktır." }, { status: 403 });
  }
  const [users, units] = await Promise.all([
    prisma.userAccount.findMany({
      where: { isActive: true },
      select: { id: true, email: true, displayName: true },
      orderBy: { displayName: "asc" }
    }),
    prisma.orgUnit.findMany({
      where: { isActive: true },
      select: { id: true, code: true, name: true },
      orderBy: { code: "asc" }
    })
  ]);
  return NextResponse.json({ data: { users, units } });
}
