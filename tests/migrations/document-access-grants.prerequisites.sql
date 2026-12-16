-- Minimal prerequisite tables for an isolated smoke test of the access-grant migration.
-- This deliberately tests the migration's foreign keys and constraints without
-- pretending to be a full application database baseline.
CREATE TABLE "Document" ("id" TEXT NOT NULL PRIMARY KEY);
CREATE TABLE "UserAccount" ("id" TEXT NOT NULL PRIMARY KEY);
CREATE TABLE "OrgUnit" ("id" TEXT NOT NULL PRIMARY KEY);

INSERT INTO "Document" ("id") VALUES ('doc-1'), ('doc-2');
INSERT INTO "UserAccount" ("id") VALUES ('user-1'), ('user-2');
INSERT INTO "OrgUnit" ("id") VALUES ('unit-1'), ('unit-2');
