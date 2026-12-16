import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/lib/prisma";
import { hashSessionToken } from "../src/lib/auth";

const baseUrl = process.env.API_BASE_URL;
const suffix = randomUUID().replace(/-/g, "").slice(0, 12);

test("HTTP APIs enforce system-account and unit-administration boundaries", { skip: !baseUrl }, async t => {
  const unitId = "admin-http-unit-" + suffix;
  const adminId = "admin-http-admin-" + suffix;
  const govId = "admin-http-gov-" + suffix;
  const memberId = "admin-http-member-" + suffix;
  const createdUserEmailId = "admin-http-created-" + suffix;
  const restrictedDocumentId = "admin-http-restricted-" + suffix;
  let createdUserId: string | null = null;
  let createdUnitId: string | null = null;
  const adminToken = "admin-http-session-" + randomUUID();
  const govToken = "gov-http-session-" + randomUUID();
  const memberToken = "member-http-session-" + randomUUID();
  const userIds = [adminId, govId, memberId];
  const tokens = [
    { token: adminToken, userId: adminId },
    { token: govToken, userId: govId },
    { token: memberToken, userId: memberId }
  ];

  await prisma.orgUnit.create({ data: { id: unitId, code: "AU-" + suffix, name: "Administration HTTP Unit" } });
  await prisma.userAccount.createMany({ data: [
    { id: adminId, email: adminId + "@integration.invalid", displayName: "HTTP System Admin", passwordHash: "unused", systemRole: "ADMIN" },
    { id: govId, email: govId + "@integration.invalid", displayName: "HTTP Governance Admin", passwordHash: "unused", systemRole: "GOVERNANCE_ADMIN" },
    { id: memberId, email: memberId + "@integration.invalid", displayName: "HTTP Unit Member", passwordHash: "unused", systemRole: "USER" }
  ] });
  await prisma.userUnitMembership.create({ data: { userId: memberId, unitId, role: "VIEWER" } });
  await prisma.authSession.createMany({ data: tokens.map(session => ({
    tokenHash: hashSessionToken(session.token),
    userId: session.userId,
    expiresAt: new Date(Date.now() + 10 * 60_000)
  })) });
  await prisma.document.create({ data: {
    id: restrictedDocumentId,
    recordNumber: "VAM-REC-ADMIN-HTTP-" + suffix,
    title: "Restricted Audit Fixture",
    documentType: "POL",
    ownerUnitId: unitId,
    confidentiality: "RESTRICTED"
  } });
  await prisma.auditEvent.create({ data: {
    entityType: "Document",
    entityId: restrictedDocumentId,
    actorId: adminId,
    action: "CREATED",
    details: { marker: "RESTRICTED_AUDIT_MUST_NOT_APPEAR" }
  } });

  t.after(async () => {
    await prisma.auditEvent.deleteMany({ where: { entityId: { in: [unitId, restrictedDocumentId, ...(createdUserId ? [createdUserId] : []), ...(createdUnitId ? [createdUnitId] : [])] } } });
    await prisma.orgUnitHistory.deleteMany({ where: { unitId: { in: [unitId, ...(createdUnitId ? [createdUnitId] : [])] } } });
    if (createdUnitId) await prisma.orgUnit.deleteMany({ where: { id: createdUnitId } });
    await prisma.document.deleteMany({ where: { id: restrictedDocumentId } });
    await prisma.authSession.deleteMany({ where: { userId: { in: [...userIds, ...(createdUserId ? [createdUserId] : [])] } } });
    await prisma.userUnitMembership.deleteMany({ where: { userId: { in: [...userIds, ...(createdUserId ? [createdUserId] : [])] } } });
    await prisma.userAccount.deleteMany({ where: { id: { in: [...userIds, ...(createdUserId ? [createdUserId] : [])] } } });
    await prisma.orgUnit.deleteMany({ where: { id: unitId } });
  });

  const request = (path: string, token?: string, init: RequestInit = {}) => fetch(baseUrl + path, {
    ...init,
    headers: {
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...(init.headers || {}),
      ...(token ? { cookie: "vamola_session=" + token } : {})
    }
  });
  const json = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

  assert.equal((await request("/api/users")).status, 401);
  assert.equal((await request("/api/users", govToken)).status, 403);
  assert.equal((await request("/api/users", memberToken)).status, 403);
  assert.equal((await request("/api/users", adminToken)).status, 200);

  assert.equal((await request("/api/audit", memberToken)).status, 403);
  const adminAuditResponse = await request("/api/audit", adminToken);
  assert.equal(adminAuditResponse.status, 200);
  const adminAuditPayload = await adminAuditResponse.json() as { data: Array<{ entityId: string }> };
  assert.equal(adminAuditPayload.data.some(event => event.entityId === restrictedDocumentId), false);
  const governanceAuditResponse = await request("/api/audit", govToken);
  assert.equal(governanceAuditResponse.status, 200);
  const governanceAuditPayload = await governanceAuditResponse.json() as { data: Array<{ entityId: string }> };
  assert.equal(governanceAuditPayload.data.some(event => event.entityId === restrictedDocumentId), false);
  assert.equal((await request("/api/access-control/documents", adminToken)).status, 403);
  assert.equal((await request("/api/access-control/documents", memberToken)).status, 403);
  assert.equal((await request("/api/access-control/documents", govToken)).status, 200);
  assert.equal((await request("/api/access-control/targets", adminToken)).status, 403);
  assert.equal((await request("/api/access-control/targets", memberToken)).status, 403);
  assert.equal((await request("/api/access-control/targets", govToken)).status, 200);
  assert.equal((await request("/api/users", govToken, json({
    email: "blocked-" + suffix + "@integration.invalid", displayName: "Blocked User", password: "LongPassword123", systemRole: "USER"
  }))).status, 403);

  const invalidSystemRole = await request("/api/users", adminToken, json({
    email: "invalid-role-" + suffix + "@integration.invalid", displayName: "Invalid Role", password: "LongPassword123", systemRole: "VIEWER"
  }));
  assert.equal(invalidSystemRole.status, 400);

  const invalidMembershipRole = await request("/api/users", adminToken, json({
    email: "invalid-member-" + suffix + "@integration.invalid", displayName: "Invalid Membership", password: "LongPassword123",
    memberships: [{ unitId, role: "ADMIN" }]
  }));
  assert.equal(invalidMembershipRole.status, 400);

  const created = await request("/api/users", adminToken, json({
    email: createdUserEmailId + "@integration.invalid", displayName: "Created HTTP User", password: "LongPassword123",
    systemRole: "USER", memberships: [{ unitId, role: "EDITOR" }]
  }));
  assert.equal(created.status, 201);
  const createdPayload = await created.json() as { data: { id: string } };
  createdUserId = createdPayload.data.id;
  assert.ok(createdUserId);

  assert.equal((await request("/api/users/" + createdUserId, govToken, {
    method: "PATCH", body: JSON.stringify({ systemRole: "ADMIN" }), headers: { "content-type": "application/json" }
  })).status, 403);

  const invalidRoleUpdate = await request("/api/users/" + createdUserId, adminToken, {
    method: "PATCH", body: JSON.stringify({ systemRole: "UNIT_MANAGER" })
  });
  assert.equal(invalidRoleUpdate.status, 400);

  const invalidMembershipUpdate = await request("/api/users/" + createdUserId, adminToken, {
    method: "PATCH", body: JSON.stringify({ memberships: [{ unitId, role: "GOVERNANCE_ADMIN" }] })
  });
  assert.equal(invalidMembershipUpdate.status, 400);

  assert.equal((await request("/api/users/" + adminId, adminToken, {
    method: "PATCH", body: JSON.stringify({ systemRole: "USER" })
  })).status, 409);

  const memberUnits = await request("/api/units", memberToken);
  assert.equal(memberUnits.status, 200);
  const memberUnitsPayload = await memberUnits.json() as { data: Array<{ id: string }> };
  assert.deepEqual(memberUnitsPayload.data.map(unit => unit.id), [unitId]);
  assert.equal((await request("/api/units", adminToken)).status, 200);
  assert.equal((await request("/api/units", govToken)).status, 200);

  assert.equal((await request("/api/documents/import", adminToken, json({ records: [] }))).status, 403);
  assert.equal((await request("/api/documents/import", memberToken, json({ records: [] }))).status, 403);
  assert.equal((await request("/api/documents/import", govToken, json({ records: [] }))).status, 400);

  const unitBody = { code: "CREATED-" + suffix, name: "Created by Governance" };
  assert.equal((await request("/api/units", adminToken, json(unitBody))).status, 403);
  assert.equal((await request("/api/units", memberToken, json(unitBody))).status, 403);
  const createdUnitResponse = await request("/api/units", govToken, json(unitBody));
  assert.equal(createdUnitResponse.status, 201);
  const createdUnitPayload = await createdUnitResponse.json() as { data: { id: string } };
  createdUnitId = createdUnitPayload.data.id;

  assert.equal((await request("/api/units/" + unitId, adminToken)).status, 403);
  assert.equal((await request("/api/units/" + unitId, memberToken)).status, 403);
  assert.equal((await request("/api/units/" + unitId, govToken)).status, 200);
  assert.equal((await request("/api/units/" + unitId, adminToken, {
    method: "PATCH", body: JSON.stringify({ name: "Unauthorized Rename" })
  })).status, 403);
  assert.equal((await request("/api/units/" + unitId, govToken, {
    method: "PATCH", body: JSON.stringify({ name: "Governance Updated Unit" })
  })).status, 200);

});
