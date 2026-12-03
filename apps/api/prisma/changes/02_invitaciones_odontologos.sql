BEGIN;

ALTER TABLE "usuarios"
  ADD COLUMN IF NOT EXISTS "invitacion_hash" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "invitacion_expira_en" TIMESTAMPTZ(6);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_usuarios_invitacion_hash"
  ON "usuarios" ("invitacion_hash");

COMMIT;
