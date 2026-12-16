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
  const documents = await prisma.document.findMany({
    where: { confidentiality: { in: ["CONFIDENTIAL", "RESTRICTED"] } },
    select: {
      id: true, recordNumber: true, title: true, documentType: true, confidentiality: true, updatedAt: true,
      ownerUnit: { select: { id: true, code: true, name: true } },
      accessGrants: {
        select: {
          id: true, userId: true, unitId: true, createdAt: true,
          user: { select: { id: true, email: true, displayName: true } },
          unit: { select: { id: true, code: true, name: true } }
        },
        orderBy: { createdAt: "asc" }
      }
    },
    orderBy: [{ confidentiality: "desc" }, { updatedAt: "desc" }]
  });
  return NextResponse.json({ data: documents });
}
