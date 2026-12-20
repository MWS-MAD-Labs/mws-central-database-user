ALTER TYPE "AuditAction" ADD VALUE 'CREATE_HEALTH_MEASUREMENT';

CREATE TABLE "health_measurements" (
    "id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "measured_at" DATE NOT NULL,
    "height_cm" DECIMAL(4,1),
    "weight_kg" DECIMAL(4,1),
    "bmi" DECIMAL(5,1),
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "health_measurements_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "health_measurements_student_id_measured_at_idx" ON "health_measurements"("student_id", "measured_at");
ALTER TABLE "health_measurements" ADD CONSTRAINT "health_measurements_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "health_measurements" ADD CONSTRAINT "health_measurements_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
