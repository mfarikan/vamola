import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canReadDocument,
  canManageDocumentAccess,
  canEditDocument,
  canReviewDocument,
  canDecideApprovalTask,
  canRemoveDocumentOwner,
  hasSystemRole,
  hasUnitRole,
  isSystemAdministrator,
  isValidSystemAccountRole,
  isValidUnitMembershipRole,
  isValidUnitMembershipAssignments
} from "../src/lib/authorization";

const user = (systemRole = "USER", memberships: Array<{unitId:string;role:string}> = []) => ({
  id: "user-1", systemRole, memberships
});

test("document access is limited to the owning active unit membership", () => {
  assert.equal(canReadDocument(user("USER", [{unitId:"unit-a",role:"VIEWER"}]), "unit-a"), true);
  assert.equal(canReadDocument(user("USER", [{unitId:"unit-b",role:"EDITOR"}]), "unit-a"), false);
  assert.equal(canReadDocument(user("USER", [{unitId:"unit-a",role:"VIEWER"}]), null), false);
});

test("PUBLIC records are readable by authenticated users and global roles", () => {
  assert.equal(canReadDocument(user("USER"), null, "PUBLIC"), true);
  assert.equal(canReadDocument(user("ADMIN"), null, "PUBLIC"), true);
  assert.equal(canReadDocument(user("GOVERNANCE_ADMIN"), null, "PUBLIC"), true);
});

test("INTERNAL records remain scoped to the owning unit except for global roles", () => {
  assert.equal(canReadDocument(user("USER", [{unitId:"unit-a",role:"VIEWER"}]), "unit-a", "INTERNAL"), true);
  assert.equal(canReadDocument(user("USER", [{unitId:"unit-b",role:"EDITOR"}]), "unit-a", "INTERNAL"), false);
  assert.equal(canReadDocument(user("ADMIN"), "unit-a", "INTERNAL"), true);
  assert.equal(canReadDocument(user("GOVERNANCE_ADMIN"), "unit-a", "INTERNAL"), true);
});

test("CONFIDENTIAL and RESTRICTED require explicit user or unit grants, including for administrators", () => {
  const admin = user("ADMIN");
  const governance = user("GOVERNANCE_ADMIN");
  const ordinary = user("USER", [{unitId:"unit-a",role:"VIEWER"}]);
  for (const level of ["CONFIDENTIAL", "RESTRICTED"]) {
    assert.equal(canReadDocument(admin, "unit-a", level), false);
    assert.equal(canReadDocument(governance, "unit-a", level), false);
    assert.equal(canReadDocument(ordinary, "unit-a", level), false);
    assert.equal(canReadDocument(admin, "unit-a", level, [{userId:"admin-id",unitId:null}]), false);
    assert.equal(canReadDocument(admin, "unit-a", level, [{userId:admin.id,unitId:null}]), true);
    assert.equal(canReadDocument(governance, "unit-a", level, [{userId:governance.id,unitId:null}]), true);
    assert.equal(canReadDocument(ordinary, "unit-a", level, [{userId:null,unitId:"unit-a"}]), true);
    const crossUnitUser = user("USER", [{unitId:"unit-b",role:"VIEWER"}]);
    assert.equal(canReadDocument(crossUnitUser, "unit-a", level, [{userId:null,unitId:"unit-a"}]), false);
    assert.equal(canReadDocument(crossUnitUser, "unit-a", level, [{userId:crossUnitUser.id,unitId:null}]), true);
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

test("only GOVERNANCE_ADMIN can manage explicit confidentiality grants", () => {
  assert.equal(canManageDocumentAccess(user("GOVERNANCE_ADMIN")), true);
  assert.equal(canManageDocumentAccess(user("ADMIN")), false);
  assert.equal(canManageDocumentAccess(user("UNIT_MANAGER", [{unitId:"unit-a",role:"UNIT_MANAGER"}])), false);
  assert.equal(canManageDocumentAccess(user("USER")), false);
});


test("system account roles and organizational-unit membership roles are separate", () => {
  for (const role of ["USER", "ADMIN", "GOVERNANCE_ADMIN"]) {
    assert.equal(isValidSystemAccountRole(role), true);
  }
  for (const role of ["UNIT_MANAGER", "DOCUMENT_OWNER", "EDITOR", "REVIEWER", "VIEWER"]) {
    assert.equal(isValidSystemAccountRole(role), false);
    assert.equal(isValidUnitMembershipRole(role), true);
  }
  assert.equal(isValidUnitMembershipRole("GOVERNANCE_ADMIN"), false);
  assert.equal(isValidSystemAccountRole("UNKNOWN"), false);
  assert.equal(isValidUnitMembershipRole(null), false);
});

test("unit membership assignment payloads are bounded, unique, and role-safe", () => {
  assert.equal(isValidUnitMembershipAssignments([]), true);
  assert.equal(isValidUnitMembershipAssignments([{ unitId: "unit-a", role: "EDITOR" }, { unitId: "unit-b", role: "REVIEWER" }]), true);
  assert.equal(isValidUnitMembershipAssignments([{ unitId: "unit-a", role: "ADMIN" }]), false);
  assert.equal(isValidUnitMembershipAssignments([{ unitId: "", role: "EDITOR" }]), false);
  assert.equal(isValidUnitMembershipAssignments([{ unitId: "unit-a", role: "EDITOR" }, { unitId: "unit-a", role: "VIEWER" }]), false);
  assert.equal(isValidUnitMembershipAssignments(Array.from({ length: 51 }, (_, i) => ({ unitId: "unit-" + i, role: "VIEWER" }))), false);
  assert.equal(isValidUnitMembershipAssignments(null), false);
  assert.equal(isValidUnitMembershipAssignments([{ unitId: "unit-a" }]), false);
});
