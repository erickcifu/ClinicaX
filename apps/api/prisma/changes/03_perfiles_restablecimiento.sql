BEGIN;

ALTER TABLE "usuarios"
  ADD COLUMN IF NOT EXISTS "restablecimiento_hash" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "restablecimiento_expira_en" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "version_sesion" INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_usuarios_restablecimiento_hash"
  ON "usuarios" ("restablecimiento_hash");

COMMIT;
