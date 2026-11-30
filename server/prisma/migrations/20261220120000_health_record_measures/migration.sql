-- The last height and weight of a student, for the reports of the school.
ALTER TABLE "health_records" ADD COLUMN "height_cm" DECIMAL(4,1);
ALTER TABLE "health_records" ADD COLUMN "weight_kg" DECIMAL(4,1);
