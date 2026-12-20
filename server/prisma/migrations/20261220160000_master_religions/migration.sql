-- Religion codes are master data. Existing reports keep their stored snapshots.
CREATE TABLE "master_religions" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(64) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "master_religions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "master_religions_code_key" ON "master_religions"("code");
CREATE UNIQUE INDEX "master_religions_name_key" ON "master_religions"("name");

INSERT INTO "master_religions" ("id", "code", "name", "sort_order", "created_at", "updated_at") VALUES
  ('religion-islam', 'ISLAM', 'Islam', 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('religion-protestantism', 'PROTESTANTISM', 'Protestant', 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('religion-catholicism', 'CATHOLICISM', 'Catholic', 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('religion-hinduism', 'HINDUISM', 'Hindu', 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('religion-buddhism', 'BUDDHISM', 'Buddhist', 50, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('religion-confucianism', 'CONFUCIANISM', 'Confucian', 60, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('religion-other', 'OTHER', 'Other', 1000, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "master_religions" ("id", "code", "name", "sort_order", "created_at", "updated_at")
SELECT 'religion-' || md5(custom.code), custom.code, custom.name, 200 + row_number() OVER (ORDER BY custom.name), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM (
  SELECT DISTINCT ON (upper(regexp_replace(trim("religion_other"), '[^A-Za-z0-9]+', '_', 'g')))
    'CUSTOM_' || upper(regexp_replace(trim("religion_other"), '[^A-Za-z0-9]+', '_', 'g')) AS code,
    trim("religion_other") AS name
  FROM "persons"
  WHERE "religion" = 'OTHER' AND "religion_other" IS NOT NULL AND trim("religion_other") <> ''
  ORDER BY upper(regexp_replace(trim("religion_other"), '[^A-Za-z0-9]+', '_', 'g')), "id"
) custom
WHERE custom.code <> 'CUSTOM_'
ON CONFLICT ("code") DO NOTHING;

ALTER TABLE "master_subjects"
  ALTER COLUMN "religion_codes" TYPE VARCHAR(64)[]
  USING "religion_codes"::text[];
