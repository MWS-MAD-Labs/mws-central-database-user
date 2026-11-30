-- The pillar of the philosophy of the school a subject belongs to, for the Mid Semester report of a class.
CREATE TYPE "ReportPillar" AS ENUM ('ARTISTIC_ABILITY', 'PRACTICAL_SKILLS', 'PASSION', 'INTELLECT', 'NATURALISTIC_ABILITY', 'EXCELLENCE', 'SOCIAL_RESPONSIBILITY', 'SPIRITUAL_WELL_BEING');

ALTER TABLE "master_subjects" ADD COLUMN "pillar" "ReportPillar";
