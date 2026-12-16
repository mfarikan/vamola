import { test } from "node:test";
import assert from "node:assert/strict";
import { NextResponse } from "next/server";
import { createDocumentAccessHandlers, readDocumentResponse } from "../src/lib/document-access-api";

const governance = { id: "gov-1", systemRole: "GOVERNANCE_ADMIN", memberships: [] };
const admin = { id: "admin-1", systemRole: "ADMIN", memberships: [] };
const unitA = { id: "unit-a-user", systemRole: "USER", memberships: [{ unitId: "unit-a", role: "VIEWER" }] };
const unitB = { id: "unit-b-user", systemRole: "USER", memberships: [{ unitId: "unit-b", role: "VIEWER" }] };

function harness(actor: typeof governance | typeof admin | typeof unitA = governance) {
  let grants: Array<{ id: string; documentId: string; userId: string | null; unitId: string | null }> = [
    { id: "grant-a", documentId: "doc-1", userId: null, unitId: "unit-a" }
  ];
  const audits: string[] = [];
  const doc = { id: "doc-1", confidentiality: "CONFIDENTIAL", ownerUnitId: "unit-a", accessGrants: grants };
  const db = {
    document: { findUnique: async () => ({ ...doc, accessGrants: grants }) },
    documentAccessGrant: {
      findMany: async () => grants,
      findFirst: async ({ where }: any) => grants.find(g => g.id === where.id && g.documentId === where.documentId) ?? null,
      create: async ({ data }: any) => { const g = { id: "grant-new", documentId: data.documentId, userId: data.userId, unitId: data.unitId }; grants.push(g); return g; },
      delete: async ({ where }: any) => { grants = grants.filter(g => g.id !== where.id); return {}; }
    },
    userAccount: { findFirst: async () => ({ id: "active-user" }) },
    orgUnit: { findFirst: async () => ({ id: "active-unit" }) },
    auditEvent: { create: async ({ data }: any) => { audits.push(data.action); return {}; } },
    $transaction: async (fn: any) => fn(db)
  };
  const handlers = createDocumentAccessHandlers({
    requireSession: async () => ({ user: actor, response: null }),
    prisma: db as never
  });
  return { handlers, db, audits, getGrants: () => grants };
}
const params = Promise.resolve({ id: "doc-1" });
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

test("access-grant API rejects unauthenticated requests before touching records", async () => {
  const { handlers } = createDocumentAccessHandlers({
    requireSession: async () => ({ user: null, response: NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 }) }),
    prisma: {} as never
  });
  const response = await handlers.GET(new Request("http://localhost"), { params });
  assert.equal(response.status, 401);
});

test("ordinary users and ADMIN cannot inspect or mutate grant records", async () => {
  for (const actor of [unitA, admin]) {
    const { handlers } = harness(actor as typeof unitA);
    assert.equal((await handlers.GET(new Request("http://localhost"), { params })).status, 403);
    assert.equal((await handlers.POST(new Request("http://localhost", { method: "POST", body: JSON.stringify({ userId: "target" }) }), { params })).status, 403);
    assert.equal((await handlers.DELETE(new Request("http://localhost?grantId=grant-a", { method: "DELETE" }), { params })).status, 403);
  }
});

test("GOVERNANCE_ADMIN can grant, inspect and revoke access with audit events", async () => {
  const { handlers, audits, getGrants } = harness();
  const created = await handlers.POST(new Request("http://localhost", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ userId: "target-user" }) }), { params });
  assert.equal(created.status, 201);
  assert.equal((await handlers.GET(new Request("http://localhost"), { params })).status, 200);
  const revoked = await handlers.DELETE(new Request("http://localhost?grantId=grant-new", { method: "DELETE" }), { params });
  assert.equal(revoked.status, 200);
  assert.equal(getGrants().some(g => g.id === "grant-new"), false);
  assert.deepEqual(audits, ["ACCESS_GRANTED", "ACCESS_REVOKED"]);
});

test("unit grant permits active owner-unit members but blocks cross-unit users and ADMIN without explicit grant", async () => {
  const { db } = harness();
  const doc = await db.document.findUnique({});
  const allowed = await readDocumentResponse("doc-1", unitA, db as never);
  assert.equal(allowed.status, 200);
  const allowedBody = await allowed.json() as { data: Record<string, unknown> };
  assert.equal("accessGrants" in allowedBody.data, false, "grant internals must not leak in document response");
  assert.equal((await readDocumentResponse("doc-1", unitB, db as never)).status, 403);
  assert.equal((await readDocumentResponse("doc-1", admin, db as never)).status, 403);
  assert.equal(doc.confidentiality, "CONFIDENTIAL");
});

test("direct user grant permits a cross-unit user; revocation removes that access", async () => {
  const { handlers, db, getGrants } = harness();
  const grants = getGrants();
  grants.push({ id: "grant-user", documentId: "doc-1", userId: unitB.id, unitId: null });
  assert.equal((await readDocumentResponse("doc-1", unitB, db as never)).status, 200);
  const revoked = await handlers.DELETE(new Request("http://localhost?grantId=grant-user", { method: "DELETE" }), { params });
  assert.equal(revoked.status, 200);
  assert.equal((await readDocumentResponse("doc-1", unitB, db as never)).status, 403);
});

test("grant API rejects ambiguous targets and non-protected documents", async () => {
  const { handlers, db } = harness();
  const both = await handlers.POST(new Request("http://localhost", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ userId: "target", unitId: "unit-a" })
  }), { params });
  assert.equal(both.status, 400);

  (db.document.findUnique as any) = async () => ({ id: "doc-public", confidentiality: "PUBLIC" });
  const publicDoc = await handlers.POST(new Request("http://localhost", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ userId: "target" })
  }), { params: Promise.resolve({ id: "doc-public" }) });
  assert.equal(publicDoc.status, 409);
});

test("GOVERNANCE_ADMIN has no implicit content access; an explicit grant is required", async () => {
  const { db } = harness();
  assert.equal((await readDocumentResponse("doc-1", governance, db as never)).status, 403);
});
