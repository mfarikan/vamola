import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/lib/prisma";
import { createDocumentAccessHandlers, readDocumentResponse } from "../src/lib/document-access-api";

const suffix = randomUUID().replace(/-/g, "").slice(0, 12);
const governance = { id: "gov-" + suffix, systemRole: "GOVERNANCE_ADMIN", memberships: [] };
const admin = { id: "admin-" + suffix, systemRole: "ADMIN", memberships: [] };
const userA = { id: "user-a-" + suffix, systemRole: "USER", memberships: [{ unitId: "unit-a-" + suffix, role: "VIEWER" }] };
const userB = { id: "user-b-" + suffix, systemRole: "USER", memberships: [{ unitId: "unit-b-" + suffix, role: "VIEWER" }] };

test("PostgreSQL API integration: grants, cross-unit isolation, admin exception and revocation", async t => {
  const unitAId = userA.memberships[0].unitId;
  const unitBId = userB.memberships[0].unitId;
  const documentId = "doc-" + suffix;
  const createdUserIds: string[] = [];
  let grantId: string | undefined;

  await prisma.orgUnit.createMany({ data: [
    { id: unitAId, code: "A-" + suffix, name: "Integration Unit A" },
    { id: unitBId, code: "B-" + suffix, name: "Integration Unit B" }
  ]});
  await prisma.userAccount.createMany({ data: [
    { id: governance.id, email: governance.id + "@integration.invalid", displayName: "Governance Test", passwordHash: "not-used", systemRole: "GOVERNANCE_ADMIN" },
    { id: admin.id, email: admin.id + "@integration.invalid", displayName: "Admin Test", passwordHash: "not-used", systemRole: "ADMIN" },
    { id: userA.id, email: userA.id + "@integration.invalid", displayName: "Unit A Test", passwordHash: "not-used" },
    { id: userB.id, email: userB.id + "@integration.invalid", displayName: "Unit B Test", passwordHash: "not-used" }
  ]});
  createdUserIds.push(governance.id, admin.id, userA.id, userB.id);
  await prisma.userUnitMembership.createMany({ data: [
    { userId: userA.id, unitId: unitAId, role: "VIEWER" },
    { userId: userB.id, unitId: unitBId, role: "VIEWER" }
  ]});
  await prisma.document.create({ data: {
    id: documentId, recordNumber: "INT-" + suffix, title: "Confidential API integration fixture",
    documentType: "TEST", ownerUnitId: unitAId, confidentiality: "CONFIDENTIAL"
  }});

  t.after(async () => {
    await prisma.auditEvent.deleteMany({ where: { entityId: documentId } });
    await prisma.documentAccessGrant.deleteMany({ where: { documentId } });
    await prisma.document.deleteMany({ where: { id: documentId } });
    await prisma.userUnitMembership.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.userAccount.deleteMany({ where: { id: { in: createdUserIds } } });
    await prisma.orgUnit.deleteMany({ where: { id: { in: [unitAId, unitBId] } } });
  });

  const handlersFor = (actor: typeof governance | typeof admin | typeof userA | typeof userB) =>
    createDocumentAccessHandlers({ requireSession: async () => ({ user: actor, response: null }), prisma });

  assert.equal((await readDocumentResponse(documentId, userA, prisma)).status, 403);
  assert.equal((await readDocumentResponse(documentId, userB, prisma)).status, 403);
  assert.equal((await readDocumentResponse(documentId, admin, prisma)).status, 403);
  assert.equal((await readDocumentResponse(documentId, governance, prisma)).status, 403);

  const denied = handlersFor(admin);
  assert.equal((await denied.POST(new Request("http://localhost", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ userId: userB.id })
  }), { params: Promise.resolve({ id: documentId }) })).status, 403);

  const governanceHandlers = handlersFor(governance);
  const created = await governanceHandlers.POST(new Request("http://localhost", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ unitId: unitAId })
  }), { params: Promise.resolve({ id: documentId }) });
  assert.equal(created.status, 201);
  const payload = await created.json() as { data: { id: string } };
  grantId = payload.data.id;

  assert.equal((await readDocumentResponse(documentId, userA, prisma)).status, 200);
  assert.equal((await readDocumentResponse(documentId, userB, prisma)).status, 403);
  assert.equal((await readDocumentResponse(documentId, admin, prisma)).status, 403);
  assert.equal((await readDocumentResponse(documentId, governance, prisma)).status, 403);

  const revoke = await governanceHandlers.DELETE(new Request("http://localhost?grantId=" + grantId, { method: "DELETE" }), {
    params: Promise.resolve({ id: documentId })
  });
  assert.equal(revoke.status, 200);
  assert.equal((await readDocumentResponse(documentId, userA, prisma)).status, 403);
  assert.equal(await prisma.auditEvent.count({ where: { entityId: documentId, action: "ACCESS_GRANTED" } }), 1);
  assert.equal(await prisma.auditEvent.count({ where: { entityId: documentId, action: "ACCESS_REVOKED" } }), 1);
});
