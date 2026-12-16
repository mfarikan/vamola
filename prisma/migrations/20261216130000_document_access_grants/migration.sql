CREATE TABLE "DocumentAccessGrant" (
  "id" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "userId" TEXT,
  "unitId" TEXT,
  "grantedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DocumentAccessGrant_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DocumentAccessGrant_documentId_idx" ON "DocumentAccessGrant"("documentId");
CREATE INDEX "DocumentAccessGrant_userId_idx" ON "DocumentAccessGrant"("userId");
CREATE INDEX "DocumentAccessGrant_unitId_idx" ON "DocumentAccessGrant"("unitId");

ALTER TABLE "DocumentAccessGrant"
  ADD CONSTRAINT "DocumentAccessGrant_documentId_fkey"
  FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DocumentAccessGrant"
  ADD CONSTRAINT "DocumentAccessGrant_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "UserAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DocumentAccessGrant"
  ADD CONSTRAINT "DocumentAccessGrant_unitId_fkey"
  FOREIGN KEY ("unitId") REFERENCES "OrgUnit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DocumentAccessGrant"
  ADD CONSTRAINT "DocumentAccessGrant_exactly_one_subject_check"
  CHECK (("userId" IS NOT NULL)::integer + ("unitId" IS NOT NULL)::integer = 1);

-- PostgreSQL partial unique indexes prevent duplicate direct-user and unit grants.
CREATE UNIQUE INDEX "DocumentAccessGrant_documentId_userId_unique"
  ON "DocumentAccessGrant"("documentId", "userId")
  WHERE "userId" IS NOT NULL;

CREATE UNIQUE INDEX "DocumentAccessGrant_documentId_unitId_unique"
  ON "DocumentAccessGrant"("documentId", "unitId")
  WHERE "unitId" IS NOT NULL;
