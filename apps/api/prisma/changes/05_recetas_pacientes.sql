BEGIN;
ALTER TABLE recetas ADD COLUMN IF NOT EXISTS clave_idempotencia UUID;
CREATE UNIQUE INDEX IF NOT EXISTS uq_recetas_clinica_clave ON recetas(id_clinica, clave_idempotencia);
COMMIT;
