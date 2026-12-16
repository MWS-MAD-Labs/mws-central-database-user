ALTER TYPE "AuditAction" ADD VALUE 'APPLICATION_MENTOR_ASSIGN';
ALTER TYPE "AuditAction" ADD VALUE 'APPLICATION_MENTOR_END';

CREATE TABLE "application_mentor_assignments" (
  "id" TEXT NOT NULL,
  "application_id" TEXT NOT NULL,
  "mentee_person_id" TEXT NOT NULL,
  "mentor_person_id" TEXT NOT NULL,
  "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ended_at" TIMESTAMP(3),
  "assigned_by_id" TEXT,
  "ended_by_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "application_mentor_assignments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "application_mentor_assignments_mentee_person_id_fkey" FOREIGN KEY ("mentee_person_id") REFERENCES "persons"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "application_mentor_assignments_mentor_person_id_fkey" FOREIGN KEY ("mentor_person_id") REFERENCES "persons"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "application_mentor_assignments_not_self" CHECK ("mentee_person_id" <> "mentor_person_id")
);

CREATE INDEX "application_mentor_assignments_application_id_mentee_person_id_idx"
  ON "application_mentor_assignments"("application_id", "mentee_person_id");
CREATE INDEX "application_mentor_assignments_application_id_mentor_person_id_idx"
  ON "application_mentor_assignments"("application_id", "mentor_person_id");

-- One open mentor per mentee per application.
CREATE UNIQUE INDEX "application_mentor_assignments_active_mentee_key"
  ON "application_mentor_assignments"("application_id", "mentee_person_id")
  WHERE "ended_at" IS NULL;
