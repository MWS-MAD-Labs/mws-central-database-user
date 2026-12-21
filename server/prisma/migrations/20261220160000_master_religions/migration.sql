-- Religion codes are master data. Existing reports keep their stored snapshots.
-- Safe to run again after a partial run.
CREATE TABLE IF NOT EXISTS "master_religions" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(64) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "master_religions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "master_religions_code_key" ON "master_religions"("code");
CREATE UNIQUE INDEX IF NOT EXISTS "master_religions_name_key" ON "master_religions"("name");

INSERT INTO "master_religions" ("id", "code", "name", "sort_order", "created_at", "updated_at") VALUES
  ('religion-islam', 'ISLAM', 'Islam', 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('religion-protestantism', 'PROTESTANTISM', 'Protestant', 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('religion-catholicism', 'CATHOLICISM', 'Catholic', 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('religion-hinduism', 'HINDUISM', 'Hindu', 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('religion-buddhism', 'BUDDHISM', 'Buddhist', 50, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('religion-confucianism', 'CONFUCIANISM', 'Confucian', 60, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('religion-other', 'OTHER', 'Other', 1000, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT DO NOTHING;

-- Free-text "Other" religions become master rows: one per name, cut to the column sizes, and never a name that is already there (such as "Other" or "Catholic").
INSERT INTO "master_religions" ("id", "code", "name", "sort_order", "created_at", "updated_at")
SELECT 'religion-' || md5(named.code), named.code, named.name, 200 + row_number() OVER (ORDER BY named.name), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM (
  SELECT DISTINCT ON (lower(custom.name)) custom.code, custom.name
  FROM (
    SELECT DISTINCT ON (upper(regexp_replace(trim("religion_other"), '[^A-Za-z0-9]+', '_', 'g')))
      'CUSTOM_' || left(upper(regexp_replace(trim("religion_other"), '[^A-Za-z0-9]+', '_', 'g')), 57) AS code,
      left(trim("religion_other"), 100) AS name
    FROM "persons"
    WHERE "religion" = 'OTHER' AND "religion_other" IS NOT NULL AND trim("religion_other") <> ''
    ORDER BY upper(regexp_replace(trim("religion_other"), '[^A-Za-z0-9]+', '_', 'g')), "id"
  ) custom
  WHERE custom.code <> 'CUSTOM_'
  ORDER BY lower(custom.name), custom.code
) named
WHERE NOT EXISTS (SELECT 1 FROM "master_religions" existing WHERE lower(existing."name") = lower(named.name))
ON CONFLICT DO NOTHING;

ALTER TABLE "master_subjects"
  ALTER COLUMN "religion_codes" TYPE VARCHAR(64)[]
  USING "religion_codes"::text[];
