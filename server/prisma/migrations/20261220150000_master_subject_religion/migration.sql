-- A Religion subject is configured in Central. Reports keep their own snapshots.
CREATE TYPE "SubjectReligionCoverageMode" AS ENUM ('ALL', 'SELECTED');

ALTER TABLE "master_subjects"
  ADD COLUMN "is_religion_subject" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "religion_coverage_mode" "SubjectReligionCoverageMode" NOT NULL DEFAULT 'ALL',
  ADD COLUMN "religion_codes" "Religion"[] NOT NULL DEFAULT ARRAY[]::"Religion"[];
