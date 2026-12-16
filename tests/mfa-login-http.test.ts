import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import { encryptMfaSecret, generateTotpSecret } from "../src/lib/mfa";

const baseUrl = process.env.API_BASE_URL;
const testKey = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
process.env.MFA_ENCRYPTION_KEY = testKey;

test("MFA password-only challenge remains rate-limited until second factor succeeds", { skip: !baseUrl }, async t => {
  const suffix = randomUUID().replace(/-/g, "").slice(0, 16);
  const userId = "mfa-http-" + suffix;
  const email = userId + "@integration.invalid";
  const password = "Mfa-Integration-Password-2026!";
  const identifier = createHash("sha256").update(email).digest("hex");

  await prisma.userAccount.create({
    data: {
      id: userId,
      email,
      displayName: "MFA HTTP Integration",
      passwordHash: await bcrypt.hash(password, 4),
      mfaEnabled: true,
      mfaSecretEncrypted: encryptMfaSecret(generateTotpSecret())
    }
  });

  t.after(async () => {
    await prisma.loginAttempt.deleteMany({ where: { identifier } });
    await prisma.authSession.deleteMany({ where: { userId } });
    await prisma.auditEvent.deleteMany({ where: { entityId: userId } });
    await prisma.userAccount.deleteMany({ where: { id: userId } });
  });

  const login = (extra: Record<string, string> = {}) => fetch(baseUrl + "/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, ...extra })
  });

  const challenge = await login();
  assert.equal(challenge.status, 200);
  assert.deepEqual(await challenge.json(), { data: { mfaRequired: true } });

  const challengeAttempts = await prisma.loginAttempt.findMany({ where: { identifier } });
  assert.equal(challengeAttempts.length, 1);
  assert.equal(challengeAttempts[0].succeeded, false, "password-only challenge must not be marked as a completed login");

  for (let i = 0; i < 4; i++) {
    const rejected = await login({ totpCode: "not-a-code" });
    assert.equal(rejected.status, 401);
  }

  const blocked = await login({ totpCode: "not-a-code" });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("retry-after"), "900");
  assert.equal(await prisma.authSession.count({ where: { userId } }), 0);
});

