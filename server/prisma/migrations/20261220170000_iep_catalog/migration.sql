CREATE TYPE "IepCatalogKind" AS ENUM (
    'PLACEMENT',
    'SUBJECT',
    'PERFORMANCE_AREA',
    'ACCOMMODATION_INSTRUCTIONAL',
    'ACCOMMODATION_ENVIRONMENT',
    'ACCOMMODATION_ASSESSMENT',
    'EVALUATION_METHOD',
    'PARENT_COMMUNICATION',
    'NON_ACADEMIC_SERVICE'
);

CREATE TABLE "iep_catalog_items" (
    "id" TEXT NOT NULL,
    "kind" "IepCatalogKind" NOT NULL,
    "label" VARCHAR(200) NOT NULL,
    "label_key" VARCHAR(200) NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "iep_catalog_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "iep_catalog_items_kind_label_key_key" ON "iep_catalog_items"("kind", "label_key");
CREATE INDEX "iep_catalog_items_kind_is_active_position_idx" ON "iep_catalog_items"("kind", "is_active", "position");
