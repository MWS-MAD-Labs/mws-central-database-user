ALTER TABLE "health_measurements" ADD COLUMN "corrects_measurement_id" TEXT;
ALTER TABLE "health_measurements" ADD CONSTRAINT "health_measurements_corrects_measurement_id_fkey" FOREIGN KEY ("corrects_measurement_id") REFERENCES "health_measurements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "health_measurements_corrects_measurement_id_idx" ON "health_measurements"("corrects_measurement_id");
