import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/auth";

export const runtime = "nodejs";

function canManageGrants(role: string) {
  return role === "GOVERNANCE_ADMIN";
}

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  if (!canManageGrants(auth.user!.systemRole)) return NextResponse.json({ error: "Gizlilik erişim yetkilerini yönetme izniniz yok." }, { status: 403 });
  const { id } = await params;
  const document = await prisma.document.findUnique({ where: { id }, select: { id: true, confidentiality: true } });
  if (!document) return NextResponse.json({ error: "Kayıt bulunamadı." }, { status: 404 });
  const grants = await prisma.documentAccessGrant.findMany({
    where: { documentId: id },
    include: { user: { select: { id: true, email: true, displayName: true } }, unit: { select: { id: true, code: true, name: true } } },
    orderBy: { createdAt: "asc" }
  });
  return NextResponse.json({ data: grants });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  if (!canManageGrants(auth.user!.systemRole)) return NextResponse.json({ error: "Gizlilik erişim yetkilerini yönetme izniniz yok." }, { status: 403 });
  try {
    const { id } = await params;
    const body = await request.json();
    const userId = typeof body.userId === "string" && body.userId.trim() ? body.userId.trim() : null;
    const unitId = typeof body.unitId === "string" && body.unitId.trim() ? body.unitId.trim() : null;
    if ((userId === null) === (unitId === null)) return NextResponse.json({ error: "Tam olarak bir kullanıcı veya birim seçilmelidir." }, { status: 400 });
    const document = await prisma.document.findUnique({ where: { id }, select: { id: true, confidentiality: true } });
    if (!document) return NextResponse.json({ error: "Kayıt bulunamadı." }, { status: 404 });
    if (!["CONFIDENTIAL", "RESTRICTED"].includes(document.confidentiality)) return NextResponse.json({ error: "Açık erişim yetkilendirmesi yalnızca CONFIDENTIAL ve RESTRICTED kayıtlar için tanımlanabilir." }, { status: 409 });
    if (userId) {
      const target = await prisma.userAccount.findFirst({ where: { id: userId, isActive: true }, select: { id: true } });
      if (!target) return NextResponse.json({ error: "Etkin kullanıcı bulunamadı." }, { status: 400 });
    }
    if (unitId) {
      const target = await prisma.orgUnit.findFirst({ where: { id: unitId, isActive: true }, select: { id: true } });
      if (!target) return NextResponse.json({ error: "Etkin organizasyon birimi bulunamadı." }, { status: 400 });
    }
    const existing = await prisma.documentAccessGrant.findFirst({ where: { documentId: id, userId, unitId } });
    if (existing) return NextResponse.json({ data: existing }, { status: 200 });
    const grant = await prisma.$transaction(async tx => {
      const created = await tx.documentAccessGrant.create({ data: { documentId: id, userId, unitId, grantedBy: auth.user!.id } });
      await tx.auditEvent.create({ data: { entityType: "Document", entityId: id, actorId: auth.user!.id, action: "ACCESS_GRANTED", details: { grantId: created.id, userId, unitId } } });
      return created;
    });
    return NextResponse.json({ data: grant }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Gizlilik erişim yetkisi oluşturulamadı." }, { status: 400 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  if (!canManageGrants(auth.user!.systemRole)) return NextResponse.json({ error: "Gizlilik erişim yetkilerini yönetme izniniz yok." }, { status: 403 });
  try {
    const { id } = await params;
    const grantId = new URL(request.url).searchParams.get("grantId");
    if (!grantId) return NextResponse.json({ error: "Erişim yetkisi kimliği zorunludur." }, { status: 400 });
    const grant = await prisma.documentAccessGrant.findFirst({ where: { id: grantId, documentId: id } });
    if (!grant) return NextResponse.json({ error: "Erişim yetkisi bulunamadı." }, { status: 404 });
    await prisma.$transaction(async tx => {
      await tx.documentAccessGrant.delete({ where: { id: grantId } });
      await tx.auditEvent.create({ data: { entityType: "Document", entityId: id, actorId: auth.user!.id, action: "ACCESS_REVOKED", details: { grantId, userId: grant.userId, unitId: grant.unitId } } });
    });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Gizlilik erişim yetkisi kaldırılamadı." }, { status: 400 });
  }
}
