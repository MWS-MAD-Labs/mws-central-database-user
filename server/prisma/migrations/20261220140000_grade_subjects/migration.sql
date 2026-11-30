-- The subjects of a grade, so which subjects a homeroom teacher holds is told in Central.
CREATE TABLE "grade_subjects" (
    "id" TEXT NOT NULL,
    "grade_id" TEXT NOT NULL,
    "subject_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "grade_subjects_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "grade_subjects_subject_id_idx" ON "grade_subjects"("subject_id");
CREATE UNIQUE INDEX "grade_subjects_grade_id_subject_id_key" ON "grade_subjects"("grade_id", "subject_id");

ALTER TABLE "grade_subjects" ADD CONSTRAINT "grade_subjects_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "grades"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "grade_subjects" ADD CONSTRAINT "grade_subjects_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "master_subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
