import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, canReadDocument, canEditDocument, canReviewDocument, hasSystemRole } from "@/lib/auth";
import { randomUUID } from "node:crypto";

export const runtime = "nodejs";

const typeLabels: Record<string, string> = {
  GOV: "Yönetişim / Kurumsal Yönetim",
  POL: "Politika",
  STD: "Standart",
  MAN: "El Kitabı",
  PRC: "Prosedür",
  INS: "İş Talimatı",
  PLN: "Plan",
  REG: "Kayıt / Sicil",
  FRM: "Form",
  RPT: "Rapor",
  AGR: "Sözleşme",
  ARC: "Mimari Belge",
  GUI: "Kılavuz"
};
const statusMap: Record<string, string> = {
  "Planlandı": "PLANNED",
  "Hazır – Onay Sürecinde": "IN_REVIEW",
  "Revizyon – Onay Bekliyor": "IN_REVIEW",
  "Revizyon – Onay Sürecinde": "IN_REVIEW",
  "Taslak": "DRAFT",
  "İncelemede": "IN_REVIEW",
  "Onaylandı – Yürürlükte": "PUBLISHED",
  "Arşivlendi": "ARCHIVED",
  "İptal Edildi": "WITHDRAWN"
};
const confirmedCodes = new Set(["ENV-001", "ENV-002", "ENV-003"]);

type ImportRow = {
  legacyId?: unknown;
  documentCode?: unknown;
  title?: unknown;
  decimalFolderCode?: unknown;
  subfolderName?: unknown;
  documentType?: unknown;
  ownerLabel?: unknown;
  responsibleUnitLabel?: unknown;
  status?: unknown;
  priority?: unknown;
  version?: unknown;
  date?: unknown;
  confidentiality?: unknown;
  relatedDocuments?: unknown;
  note?: unknown;
  ownerUnitId?: unknown;
};

function str(value: unknown) {
  return typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim();
}

function parseDate(value: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.response) return auth.response;
  if (!hasSystemRole(auth.user!, ["GOVERNANCE_ADMIN"])) return NextResponse.json({ error: "Envanter aktarımı için yönetim yetkisi gerekir." }, { status: 403 });
  try {
    const body = await request.json();
    const rows = body.records as ImportRow[];
    if (!Array.isArray(rows) || rows.length === 0 || rows.length > 500) {
      return NextResponse.json({ error: "1–500 arası envanter satırı gönderilmelidir." }, { status: 400 });
    }

    const ids = rows.map(row => str(row.legacyId));
    const duplicateIds = ids.filter((id, index) => !id || ids.indexOf(id) !== index);
    const existing = await prisma.document.findMany({
      where: { legacyId: { in: ids.filter(Boolean) } },
      select: { legacyId: true }
    });
    const existingIds = new Set(existing.map(item => item.legacyId).filter((id): id is string => Boolean(id)));
    const units = await prisma.orgUnit.findMany({ where: { isActive: true }, select: { id: true, name: true } });
    const issues: Array<{ row: number; legacyId: string; issue: string }> = [];
    const prepared = rows.map((row, index) => {
      const legacyId = str(row.legacyId);
      const title = str(row.title);
      const typeCode = str(row.documentType).toUpperCase();
      const rawStatus = str(row.status);
      const mappedStatus = statusMap[rawStatus];
      const ownerUnitId = str(row.ownerUnitId);
      if (!legacyId) issues.push({ row: index + 1, legacyId, issue: "ENVANTER KAYIT NO boş." });
      if (!title) issues.push({ row: index + 1, legacyId, issue: "Doküman adı boş." });
      if (!typeLabels[typeCode]) issues.push({ row: index + 1, legacyId, issue: "Doküman türü tanınmıyor: " + typeCode });
      if (!mappedStatus) issues.push({ row: index + 1, legacyId, issue: "Durum eşlemesi tanımlı değil: " + rawStatus });
      if (duplicateIds.includes(legacyId)) issues.push({ row: index + 1, legacyId, issue: "Dosya içinde boş veya yinelenen kayıt numarası." });
      if (existingIds.has(legacyId)) issues.push({ row: index + 1, legacyId, issue: "Bu envanter kaydı daha önce aktarılmış." });
      if (ownerUnitId && !units.some(unit => unit.id === ownerUnitId)) issues.push({ row: index + 1, legacyId, issue: "Sorumlu birim eşlemesi geçersiz." });
      const rawCode = str(row.documentCode);
      return {
        legacyId,
        title,
        documentType: typeLabels[typeCode] || typeCode,
        documentCode: confirmedCodes.has(legacyId) ? rawCode || null : null,
        legacyDocumentCode: rawCode || null,
        decimalFolderCode: str(row.decimalFolderCode) || null,
        subfolderName: str(row.subfolderName) || null,
        ownerUnitId: ownerUnitId || null,
        legacyOwnerLabel: str(row.ownerLabel) || null,
        legacyResponsibleUnitLabel: str(row.responsibleUnitLabel) || null,
        status: mappedStatus || "PLANNED",
        legacyStatus: rawStatus || null,
        priority: str(row.priority) || null,
        legacyVersionLabel: str(row.version) || null,
        legacyDate: parseDate(str(row.date)),
        legacyConfidentiality: str(row.confidentiality) || null,
        confidentiality: "INTERNAL",
        legacyRelatedDocuments: str(row.relatedDocuments) || null,
        legacyNote: str(row.note) || null,
        legacyData: JSON.parse(JSON.stringify(row))
      };
    });

    const invalidRows = new Set(issues.map(issue => issue.row));
    const preview = {
      total: rows.length,
      valid: rows.length - invalidRows.size,
      issues,
      ownerUnitMappings: prepared.filter(row => !row.ownerUnitId && row.legacyResponsibleUnitLabel).map(row => ({
        legacyId: row.legacyId,
        sourceLabel: row.legacyResponsibleUnitLabel,
        matchingUnitCount: units.filter(unit => unit.name === row.legacyResponsibleUnitLabel).length,
        exactUnitMatch: units.filter(unit => unit.name === row.legacyResponsibleUnitLabel).length === 1
          ? units.find(unit => unit.name === row.legacyResponsibleUnitLabel) || null
          : null
      })),
      codeHandling: {
        confirmedCodes: Array.from(confirmedCodes),
        proposedCodesKeptAsLegacyOnly: prepared.filter(row => row.legacyDocumentCode && !confirmedCodes.has(row.legacyId)).length
      },
      statusCounts: prepared.reduce<Record<string, number>>((acc, row) => {
        acc[row.status] = (acc[row.status] || 0) + 1;
        return acc;
      }, {})
    };

    if (body.mode !== "commit") return NextResponse.json({ data: preview });
    if (body.confirm !== true) return NextResponse.json({ error: "Aktarım için açık onay gereklidir.", data: preview }, { status: 400 });
    if (issues.length) return NextResponse.json({ error: "Hatalı veya daha önce aktarılmış satırlar düzeltilmeden aktarım yapılamaz.", data: preview }, { status: 409 });

    const result = await prisma.$transaction(async tx => {
      let imported = 0;
      for (const row of prepared) {
        const document = await tx.document.create({
          data: {
            recordNumber: "VAM-REC-" + randomUUID().slice(0, 12).toUpperCase(),
            ...row
          } as never
        });
        await tx.auditEvent.create({
          data: {
            entityType: "Document",
            entityId: document.id,
            action: "LEGACY_INVENTORY_IMPORTED",
            actorId: auth.user!.id,
            details: { legacyId: row.legacyId, legacyDocumentCode: row.legacyDocumentCode, formalCodeAssigned: Boolean(row.documentCode) }
          }
        });
        imported += 1;
      }
      return { imported };
    });

    return NextResponse.json({ data: { ...preview, imported: result.imported } }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Envanter aktarımı tamamlanamadı. Veri biçimini ve veritabanı şemasını kontrol edin." }, { status: 400 });
  }
}
