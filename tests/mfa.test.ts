import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  base32Encode,
  decryptMfaSecret,
  encryptMfaSecret,
  generateBackupCodes,
  generateTotpSecret,
  hashBackupCode,
  matchingTotpStep
} from "../src/lib/mfa";

function decodeBase32(value: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0, accumulator = 0;
  const bytes: number[] = [];
  for (const char of value) {
    accumulator = (accumulator << 5) | alphabet.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bytes.push((accumulator >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function totp(secret: string, timestamp: number) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(timestamp / 30000)));
  const digest = createHmac("sha1", decodeBase32(secret)).update(counter).digest();
  const offset = digest[digest.length - 1] & 15;
  const binary = ((digest[offset] & 127) << 24) | ((digest[offset + 1] & 255) << 16) | ((digest[offset + 2] & 255) << 8) | (digest[offset + 3] & 255);
  return String(binary % 1000000).padStart(6, "0");
}

test("Base32 encoding matches RFC alphabet output", () => {
  assert.equal(base32Encode(Buffer.from("foo", "utf8")), "MZXW6");
});

test("AES-256-GCM encrypts and decrypts MFA secrets", () => {
  process.env.MFA_ENCRYPTION_KEY = "0123456789abcdef".repeat(4);
  const secret = generateTotpSecret();
  const encrypted = encryptMfaSecret(secret);
  assert.notEqual(encrypted, secret);
  assert.equal(decryptMfaSecret(encrypted), secret);
});

test("TOTP accepts current time step and rejects invalid code", () => {
  const secret = generateTotpSecret();
  const timestamp = 1_700_000_000_000;
  const code = totp(secret, timestamp);
  assert.equal(matchingTotpStep(secret, code, timestamp), Math.floor(timestamp / 30000));
  assert.equal(matchingTotpStep(secret, "000000", timestamp) === null || matchingTotpStep(secret, "000000", timestamp) !== Math.floor(timestamp / 30000), true);
});

test("TOTP supports the adjacent 30-second time window", () => {
  const secret = generateTotpSecret();
  const timestamp = 1_700_000_000_000;
  const previousStepTimestamp = timestamp - 30000;
  const code = totp(secret, previousStepTimestamp);
  assert.equal(matchingTotpStep(secret, code, timestamp), Math.floor(previousStepTimestamp / 30000));
});

test("backup code hashing ignores separators and letter case", () => {
  assert.equal(hashBackupCode("ABCDEF-123456"), hashBackupCode("abcdef123456"));
});

test("backup codes are unique and have the requested count", () => {
  const codes = generateBackupCodes(10);
  assert.equal(codes.length, 10);
  assert.equal(new Set(codes).size, 10);
  assert.ok(codes.every(code => /^[A-F0-9]{6}(-[A-F0-9]{6}){2}$/.test(code)));
});
