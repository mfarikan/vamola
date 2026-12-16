-- Assertions executed after applying the production migration to a clean test database.
INSERT INTO "DocumentAccessGrant" ("id", "documentId", "userId", "unitId", "grantedBy")
VALUES ('grant-user-1', 'doc-1', 'user-1', NULL, 'governance-admin');
INSERT INTO "DocumentAccessGrant" ("id", "documentId", "userId", "unitId", "grantedBy")
VALUES ('grant-unit-1', 'doc-1', NULL, 'unit-1', 'governance-admin');

DO $$
BEGIN
  BEGIN
    INSERT INTO "DocumentAccessGrant" ("id", "documentId", "userId", "unitId", "grantedBy")
    VALUES ('invalid-none', 'doc-1', NULL, NULL, 'governance-admin');
    RAISE EXCEPTION 'Expected exactly-one-subject CHECK constraint to reject an empty grant';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO "DocumentAccessGrant" ("id", "documentId", "userId", "unitId", "grantedBy")
    VALUES ('invalid-both', 'doc-1', 'user-2', 'unit-2', 'governance-admin');
    RAISE EXCEPTION 'Expected exactly-one-subject CHECK constraint to reject a dual-subject grant';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO "DocumentAccessGrant" ("id", "documentId", "userId", "unitId", "grantedBy")
    VALUES ('duplicate-user', 'doc-1', 'user-1', NULL, 'governance-admin');
    RAISE EXCEPTION 'Expected unique user-grant index to reject a duplicate';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO "DocumentAccessGrant" ("id", "documentId", "userId", "unitId", "grantedBy")
    VALUES ('duplicate-unit', 'doc-1', NULL, 'unit-1', 'governance-admin');
    RAISE EXCEPTION 'Expected unique unit-grant index to reject a duplicate';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO "DocumentAccessGrant" ("id", "documentId", "userId", "unitId", "grantedBy")
    VALUES ('invalid-document', 'missing-document', 'user-2', NULL, 'governance-admin');
    RAISE EXCEPTION 'Expected document foreign key to reject a missing parent';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO "DocumentAccessGrant" ("id", "documentId", "userId", "unitId", "grantedBy")
    VALUES ('invalid-user', 'doc-1', 'missing-user', NULL, 'governance-admin');
    RAISE EXCEPTION 'Expected user foreign key to reject a missing parent';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO "DocumentAccessGrant" ("id", "documentId", "userId", "unitId", "grantedBy")
    VALUES ('invalid-unit', 'doc-1', NULL, 'missing-unit', 'governance-admin');
    RAISE EXCEPTION 'Expected unit foreign key to reject a missing parent';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
END $$;

DO $$
DECLARE
  actual_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO actual_count FROM "DocumentAccessGrant";
  IF actual_count <> 2 THEN
    RAISE EXCEPTION 'Expected exactly 2 valid grants after constraint checks, found %', actual_count;
  END IF;
END $$;
