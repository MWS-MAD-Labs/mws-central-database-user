import type { ReportPillar, SubjectReligionCoverageMode } from "../generated/prisma/client";

export type GradeSubjectListRequest = { page: number; size: number };

// One subject of one grade, as the apps that sync classes read it.
export type GradeSubjectResponseForApi = {
  grade_id: string;
  grade_name: string;
  subject_id: string;
  subject_name: string;
  subject_pillar: ReportPillar | null;
  subject_is_religion: boolean;
  subject_religion_coverage_mode: SubjectReligionCoverageMode;
  subject_religion_codes: string[];
};
