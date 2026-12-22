CREATE TYPE "InformeEstado" AS ENUM ('BORRADOR', 'FINALIZADO');

ALTER TABLE "Informes"
ADD COLUMN "estado" "InformeEstado" NOT NULL DEFAULT 'BORRADOR';

-- Los informes existentes con diagnostico completo se consideran finalizados.
UPDATE "Informes"
SET "estado" = 'FINALIZADO'
WHERE BTRIM("diagnostico") <> '';
