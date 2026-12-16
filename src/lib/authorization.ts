export type AccessGrant = { userId: string | null; unitId: string | null };
export type AccessUser = {
  id: string;
  systemRole: string;
  memberships: Array<{ unitId: string; role: string }>;
};

export const SYSTEM_ACCOUNT_ROLES = ["USER", "ADMIN", "GOVERNANCE_ADMIN"] as const;
export const UNIT_MEMBERSHIP_ROLES = ["UNIT_MANAGER", "DOCUMENT_OWNER", "EDITOR", "REVIEWER", "VIEWER"] as const;

export function isValidSystemAccountRole(value: unknown): value is typeof SYSTEM_ACCOUNT_ROLES[number] {
  return typeof value === "string" && SYSTEM_ACCOUNT_ROLES.some(role => role === value);
}

export function isValidUnitMembershipRole(value: unknown): value is typeof UNIT_MEMBERSHIP_ROLES[number] {
  return typeof value === "string" && UNIT_MEMBERSHIP_ROLES.some(role => role === value);
}

export type UnitMembershipAssignment = {
  unitId: string;
  role: typeof UNIT_MEMBERSHIP_ROLES[number];
};

export function isValidUnitMembershipAssignments(value: unknown): value is UnitMembershipAssignment[] {
  if (!Array.isArray(value) || value.length > 50) return false;
  const unitIds = new Set<string>();
  return value.every((membership: unknown) => {
    if (!membership || typeof membership !== "object") return false;
    const item = membership as Record<string, unknown>;
    if (typeof item.unitId !== "string" || !item.unitId || !isValidUnitMembershipRole(item.role) || unitIds.has(item.unitId)) return false;
    unitIds.add(item.unitId);
    return true;
  });
}

const GLOBAL_DOCUMENT_ROLES = ["ADMIN", "GOVERNANCE_ADMIN"] as const;
const EDIT_ROLES = ["UNIT_MANAGER", "DOCUMENT_OWNER", "EDITOR"] as const;
const REVIEW_ROLES = ["UNIT_MANAGER", "REVIEWER"] as const;
const HIGH_CONFIDENTIALITY = ["CONFIDENTIAL", "RESTRICTED"] as const;

export function hasSystemRole(user: AccessUser, roles: readonly string[]) {
  return user.systemRole === "ADMIN" || roles.includes(user.systemRole);
}

export function hasUnitRole(user: AccessUser, unitId: string, roles: readonly string[]) {
  return user.systemRole === "ADMIN" || user.memberships.some(m => m.unitId === unitId && roles.includes(m.role));
}

export function canReadDocument(
  user: AccessUser,
  ownerUnitId: string | null,
  confidentiality = "INTERNAL",
  grants: AccessGrant[] = []
) {
  if (HIGH_CONFIDENTIALITY.includes(confidentiality as typeof HIGH_CONFIDENTIALITY[number])) {
    return grants.some(g => (g.userId !== null && g.userId === user.id) ||
      (g.unitId !== null && user.memberships.some(m => m.unitId === g.unitId)));
  }
  if (GLOBAL_DOCUMENT_ROLES.includes(user.systemRole as typeof GLOBAL_DOCUMENT_ROLES[number])) return true;
  if (confidentiality === "PUBLIC") return true;
  return !!ownerUnitId && user.memberships.some(m => m.unitId === ownerUnitId);
}

export function canEditDocument(user: AccessUser, ownerUnitId: string | null) {
  if (GLOBAL_DOCUMENT_ROLES.includes(user.systemRole as typeof GLOBAL_DOCUMENT_ROLES[number])) return true;
  if (!ownerUnitId) return false;
  return user.memberships.some(m => m.unitId === ownerUnitId && EDIT_ROLES.includes(m.role as typeof EDIT_ROLES[number]));
}

export function canReviewDocument(user: AccessUser, ownerUnitId: string | null) {
  if (GLOBAL_DOCUMENT_ROLES.includes(user.systemRole as typeof GLOBAL_DOCUMENT_ROLES[number])) return true;
  if (!ownerUnitId) return false;
  return user.memberships.some(m => m.unitId === ownerUnitId && REVIEW_ROLES.includes(m.role as typeof REVIEW_ROLES[number]));
}

export function canDecideApprovalTask(
  user: AccessUser,
  task: { assigneeId: string | null; responsibleUnitId: string | null }
) {
  if (GLOBAL_DOCUMENT_ROLES.includes(user.systemRole as typeof GLOBAL_DOCUMENT_ROLES[number])) return true;
  if (!task.responsibleUnitId) return false;
  const isReviewer = user.memberships.some(m =>
    m.unitId === task.responsibleUnitId && REVIEW_ROLES.includes(m.role as typeof REVIEW_ROLES[number])
  );
  if (!isReviewer) return false;
  return !task.assigneeId || task.assigneeId === user.id;
}

export function isSystemAdministrator(user: AccessUser) {
  return user.systemRole === "ADMIN";
}

export function canRemoveDocumentOwner(user: AccessUser) {
  return GLOBAL_DOCUMENT_ROLES.includes(user.systemRole as typeof GLOBAL_DOCUMENT_ROLES[number]);
}

export function canManageDocumentAccess(user: AccessUser) {
  return user.systemRole === "GOVERNANCE_ADMIN";
}
