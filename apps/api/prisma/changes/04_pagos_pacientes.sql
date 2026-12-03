BEGIN;
ALTER TABLE pagos ADD COLUMN IF NOT EXISTS clave_idempotencia UUID;
CREATE UNIQUE INDEX IF NOT EXISTS uq_pagos_clinica_clave
    ON pagos (id_clinica, clave_idempotencia);
COMMIT;
