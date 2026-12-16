import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/lib/prisma";
import { hashSessionToken } from "../src/lib/auth";

const baseUrl = process.env.API_BASE_URL;
const suffix = randomUUID().replace(/-/g, "").slice(0, 12);

test("HTTP API enforces real session cookies, role boundaries, unit grants and revocation", { skip: !baseUrl }, async t => {
  const unitA = "http-unit-a-" + suffix;
  const unitB = "http-unit-b-" + suffix;
  const gov = "http-gov-" + suffix;
  const admin = "http-admin-" + suffix;
  const userA = "http-user-a-" + suffix;
  const userB = "http-user-b-" + suffix;
  const doc = "http-doc-" + suffix;
  const tokenGov = "http-session-gov-" + randomUUID();
  const tokenAdmin = "http-session-admin-" + randomUUID();
  const tokenA = "http-session-a-" + randomUUID();
  const tokenB = "http-session-b-" + randomUUID();
  const userIds = [gov, admin, userA, userB];
  const sessions = [
    { token: tokenGov, userId: gov },
    { token: tokenAdmin, userId: admin },
    { token: tokenA, userId: userA },
    { token: tokenB, userId: userB }
  ];

  await prisma.orgUnit.createMany({ data: [
    { id: unitA, code: "HA-" + suffix, name: "HTTP Unit A" },
    { id: unitB, code: "HB-" + suffix, name: "HTTP Unit B" }
  ]});
  await prisma.userAccount.createMany({ data: [
    { id: gov, email: gov + "@integration.invalid", displayName: "HTTP Governance", passwordHash: "unused", systemRole: "GOVERNANCE_ADMIN" },
    { id: admin, email: admin + "@integration.invalid", displayName: "HTTP Admin", passwordHash: "unused", systemRole: "ADMIN" },
    { id: userA, email: userA + "@integration.invalid", displayName: "HTTP Unit A", passwordHash: "unused" },
    { id: userB, email: userB + "@integration.invalid", displayName: "HTTP Unit B", passwordHash: "unused" }
  ]});
  await prisma.userUnitMembership.createMany({ data: [
    { userId: userA, unitId: unitA, role: "VIEWER" },
    { userId: userB, unitId: unitB, role: "VIEWER" }
  ]});
  await prisma.document.create({ data: {
    id: doc, recordNumber: "HTTP-" + suffix, title: "HTTP confidential access fixture",
    documentType: "TEST", ownerUnitId: unitA, confidentiality: "CONFIDENTIAL"
  }});
  await prisma.authSession.createMany({ data: sessions.map(s => ({
    tokenHash: hashSessionToken(s.token), userId: s.userId,
    expiresAt: new Date(Date.now() + 10 * 60_000)
  }))});

  t.after(async () => {
    await prisma.auditEvent.deleteMany({ where: { entityId: doc } });
    await prisma.documentAccessGrant.deleteMany({ where: { documentId: doc } });
    await prisma.authSession.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.document.deleteMany({ where: { id: doc } });
    await prisma.userUnitMembership.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.userAccount.deleteMany({ where: { id: { in: userIds } } });
    await prisma.orgUnit.deleteMany({ where: { id: { in: [unitA, unitB] } } });
  });

  const endpoint = baseUrl + "/api/documents/" + doc;
  const request = (path: string, token?: string, init: RequestInit = {}) => fetch(endpoint + path, {
    ...init,
    headers: {
      ...(init.headers || {}),
      ...(token ? { cookie: "vamola_session=" + token } : {})
    }
  });

  assert.equal((await request("/access-grants")).status, 401);
  assert.equal((await request("", tokenB)).status, 403);
  assert.equal((await request("/access-grants", tokenAdmin)).status, 403);

  const grantResponse = await request("/access-grants", tokenGov, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ unitId: unitA })
  });
  assert.equal(grantResponse.status, 201);
  const grantPayload = await grantResponse.json() as { data: { id: string } };

  assert.equal((await request("", tokenA)).status, 200);
  assert.equal((await request("", tokenB)).status, 403);
  assert.equal((await request("", tokenAdmin)).status, 403);
  assert.equal((await request("/access-grants", tokenGov)).status, 200);

  const revoked = await request("/access-grants?grantId=" + grantPayload.data.id, tokenGov, { method: "DELETE" });
  assert.equal(revoked.status, 200);
  assert.equal((await request("", tokenA)).status, 403);
});
