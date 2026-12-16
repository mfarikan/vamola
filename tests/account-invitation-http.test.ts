import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/lib/prisma";
import { hashSessionToken } from "../src/lib/auth";

const baseUrl = process.env.API_BASE_URL;
const suffix = randomUUID().replace(/-/g, "").slice(0, 12);

test("HTTP invitation and self-service account APIs enforce actor and session ownership", { skip: !baseUrl }, async t => {
  const adminId = "self-http-admin-" + suffix;
  const memberId = "self-http-member-" + suffix;
  const otherId = "self-http-other-" + suffix;
  const adminToken = "self-http-admin-token-" + randomUUID();
  const memberToken = "self-http-member-token-" + randomUUID();
  const otherToken = "self-http-other-token-" + randomUUID();
  const userIds = [adminId, memberId, otherId];
  const tokens = [
    { token: adminToken, userId: adminId },
    { token: memberToken, userId: memberId },
    { token: otherToken, userId: otherId }
  ];

  await prisma.userAccount.createMany({ data: [
    { id: adminId, email: adminId + "@integration.invalid", displayName: "Self Service Admin", passwordHash: "unused", systemRole: "ADMIN" },
    { id: memberId, email: memberId + "@integration.invalid", displayName: "Self Service Member", passwordHash: "unused", systemRole: "USER" },
    { id: otherId, email: otherId + "@integration.invalid", displayName: "Other Account", passwordHash: "unused", systemRole: "USER" }
  ] });
  await prisma.authSession.createMany({ data: tokens.map(item => ({
    tokenHash: hashSessionToken(item.token),
    userId: item.userId,
    expiresAt: new Date(Date.now() + 10 * 60_000)
  })) });

  t.after(async () => {
    await prisma.auditEvent.deleteMany({ where: { entityId: { in: userIds } } });
    await prisma.authSession.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.userUnitMembership.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.userAccount.deleteMany({ where: { id: { in: userIds } } });
  });

  const request = (path: string, token?: string, init: RequestInit = {}) => fetch(baseUrl + path, {
    ...init,
    headers: {
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...(init.headers || {}),
      ...(token ? { cookie: "vamola_session=" + token } : {})
    }
  });

  const invitationBody = {
    email: "invite-" + suffix + "@integration.invalid",
    displayName: "Invitation Boundary",
    systemRole: "USER",
    memberships: []
  };
  const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

  assert.equal((await request("/api/invitations", undefined, post(invitationBody))).status, 401);
  assert.equal((await request("/api/invitations", memberToken, post(invitationBody))).status, 403);
  assert.equal((await request("/api/invitations", adminToken, post(invitationBody))).status, 503);

  assert.equal((await request("/api/account/mfa")).status, 401);
  assert.equal((await request("/api/account/sessions")).status, 401);
  assert.equal((await request("/api/account/mfa", memberToken)).status, 200);

  const memberSessionsResponse = await request("/api/account/sessions", memberToken);
  assert.equal(memberSessionsResponse.status, 200);
  const memberSessions = await memberSessionsResponse.json() as { data: Array<{ id: string; current: boolean }> };
  assert.equal(memberSessions.data.length, 1);
  assert.equal(memberSessions.data[0].current, true);

  const otherSessionsResponse = await request("/api/account/sessions", otherToken);
  assert.equal(otherSessionsResponse.status, 200);
  const otherSessions = await otherSessionsResponse.json() as { data: Array<{ id: string }> };
  assert.equal(otherSessions.data.length, 1);
  assert.notEqual(memberSessions.data[0].id, otherSessions.data[0].id);

  const crossAccountRevoke = await request("/api/account/sessions", memberToken, {
    method: "DELETE",
    body: JSON.stringify({ sessionId: otherSessions.data[0].id })
  });
  assert.equal(crossAccountRevoke.status, 404);

  const otherSessionStillActive = await prisma.authSession.findUnique({ where: { id: otherSessions.data[0].id }, select: { revokedAt: true } });
  assert.equal(otherSessionStillActive?.revokedAt, null);

  const adminOwnSessions = await request("/api/account/sessions", adminToken);
  assert.equal(adminOwnSessions.status, 200);
  const adminPayload = await adminOwnSessions.json() as { data: Array<{ id: string }> };
  assert.equal(adminPayload.data.length, 1);
  assert.notEqual(adminPayload.data[0].id, memberSessions.data[0].id);
});

