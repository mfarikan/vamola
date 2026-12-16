import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canReadDocument,
  canEditDocument,
  canReviewDocument,
  canDecideApprovalTask,
  canRemoveDocumentOwner,
  hasSystemRole,
  hasUnitRole,
  isSystemAdministrator
} from "../src/lib/authorization";

const user = (systemRole = "USER", memberships: Array<{unitId:string;role:string}> = []) => ({
  id: "user-1", systemRole, memberships
});

test("document access is limited to the owning active unit membership", () => {
  assert.equal(canReadDocument(user("USER", [{unitId:"unit-a",role:"VIEWER"}]), "unit-a"), true);
  assert.equal(canReadDocument(user("USER", [{unitId:"unit-b",role:"EDITOR"}]), "unit-a"), false);
  assert.equal(canReadDocument(user("USER", [{unitId:"unit-a",role:"VIEWER"}]), null), false);
});

test("global document roles can read records independently of unit membership", () => {
  for (const role of ["ADMIN", "GOVERNANCE_ADMIN"]) {
    assert.equal(canReadDocument(user(role), "unit-a"), true);
    assert.equal(canReadDocument(user(role), null), true);
  }
});

test("only designated unit roles can edit documents", () => {
  for (const role of ["UNIT_MANAGER", "DOCUMENT_OWNER", "EDITOR"]) {
    assert.equal(canEditDocument(user("USER", [{unitId:"unit-a",role}]), "unit-a"), true);
  }
  for (const role of ["REVIEWER", "VIEWER"]) {
    assert.equal(canEditDocument(user("USER", [{unitId:"unit-a",role}]), "unit-a"), false);
  }
  assert.equal(canEditDocument(user("USER", [{unitId:"unit-b",role:"EDITOR"}]), "unit-a"), false);
  assert.equal(canEditDocument(user("USER"), null), false);
});

test("only designated unit roles can review and approve", () => {
  for (const role of ["UNIT_MANAGER", "REVIEWER"]) {
    assert.equal(canReviewDocument(user("USER", [{unitId:"unit-a",role}]), "unit-a"), true);
  }
  for (const role of ["DOCUMENT_OWNER", "EDITOR", "VIEWER"]) {
    assert.equal(canReviewDocument(user("USER", [{unitId:"unit-a",role}]), "unit-a"), false);
  }
  assert.equal(canReviewDocument(user("USER", [{unitId:"unit-b",role:"REVIEWER"}]), "unit-a"), false);
});

test("an assigned approver must still hold an active reviewer role in the responsible unit", () => {
  const task = {assigneeId:"user-1", responsibleUnitId:"unit-a"};
  assert.equal(canDecideApprovalTask(user("USER", [{unitId:"unit-a",role:"REVIEWER"}]), task), true);
  assert.equal(canDecideApprovalTask(user("USER", [{unitId:"unit-a",role:"UNIT_MANAGER"}]), task), true);
  assert.equal(canDecideApprovalTask(user("USER", [{unitId:"unit-a",role:"EDITOR"}]), task), false);
  assert.equal(canDecideApprovalTask(user("USER", [{unitId:"unit-b",role:"REVIEWER"}]), task), false);
  assert.equal(canDecideApprovalTask(user("USER", [{unitId:"unit-a",role:"REVIEWER"}]), {...task,assigneeId:"other-user"}), false);
});

test("unit approval tasks may be decided by any current reviewer in that unit when unassigned", () => {
  const task = {assigneeId:null, responsibleUnitId:"unit-a"};
  assert.equal(canDecideApprovalTask(user("USER", [{unitId:"unit-a",role:"REVIEWER"}]), task), true);
  assert.equal(canDecideApprovalTask(user("USER", [{unitId:"unit-a",role:"VIEWER"}]), task), false);
  assert.equal(canDecideApprovalTask(user("USER", [{unitId:"unit-b",role:"REVIEWER"}]), task), false);
});

test("approval tasks without a responsible unit cannot be decided by ordinary users", () => {
  assert.equal(canDecideApprovalTask(user("USER", [{unitId:"unit-a",role:"REVIEWER"}]), {assigneeId:"user-1",responsibleUnitId:null}), false);
});

test("global administrators can decide approval tasks", () => {
  for (const role of ["ADMIN", "GOVERNANCE_ADMIN"]) {
    assert.equal(canDecideApprovalTask(user(role), {assigneeId:"someone-else",responsibleUnitId:null}), true);
  }
});

test("system role checks do not elevate non-admin users", () => {
  assert.equal(hasSystemRole(user("USER"), ["GOVERNANCE_ADMIN"]), false);
  assert.equal(hasSystemRole(user("GOVERNANCE_ADMIN"), ["GOVERNANCE_ADMIN"]), true);
  assert.equal(hasSystemRole(user("ADMIN"), []), true);
  assert.equal(isSystemAdministrator(user("GOVERNANCE_ADMIN")), false);
  assert.equal(isSystemAdministrator(user("ADMIN")), true);
});

test("unit role checks are scoped to the requested unit", () => {
  assert.equal(hasUnitRole(user("USER", [{unitId:"unit-a",role:"EDITOR"}]), "unit-a", ["EDITOR"]), true);
  assert.equal(hasUnitRole(user("USER", [{unitId:"unit-a",role:"EDITOR"}]), "unit-b", ["EDITOR"]), false);
  assert.equal(hasUnitRole(user("ADMIN"), "unit-b", ["EDITOR"]), true);
});

test("only global governance roles can remove a document owner assignment", () => {
  assert.equal(canRemoveDocumentOwner(user("ADMIN")), true);
  assert.equal(canRemoveDocumentOwner(user("GOVERNANCE_ADMIN")), true);
  assert.equal(canRemoveDocumentOwner(user("UNIT_MANAGER", [{unitId:"unit-a",role:"UNIT_MANAGER"}])), false);
  assert.equal(canRemoveDocumentOwner(user("USER", [{unitId:"unit-a",role:"EDITOR"}])), false);
});
