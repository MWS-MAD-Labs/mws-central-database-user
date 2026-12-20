import { SubjectReligionCoverageMode, type ClassTeacherRole, type ReportPillar } from "../generated/prisma/client";

export type ClassTeacherAssignmentListRequest = {
  page: number;
  size: number;
};

export type ClassTeacherAssignmentWithRelations = {
  id: string;
  role: ClassTeacherRole;
  subject: string | null;
  subject_id: string | null;
  master_subject: { pillar: ReportPillar | null; is_religion_subject: boolean; religion_coverage_mode: SubjectReligionCoverageMode; religion_codes: string[] } | null;
  class: {
    id: string;
    name: string;
    grade: { id: string; name: string; unit: { id: string; name: string } | null };
    additional_grades: { grade: { id: string; name: string } }[];
    academic_year: { id: string; name: string; start_date: Date; end_date: Date | null };
  };
  employee: {
    id: string;
    person_id: string;
    employee_id: string;
    unit: { name: string };
    job_position: { name: string };
    person: { full_name: string; email: string };
  } | null;
  intern: {
    id: string;
    person_id: string;
    full_name: string;
    email: string;
    unit: { name: string };
    job_position: { name: string };
  } | null;
};

export type ClassTeacherWorkforceMemberResponse = {
  type: "EMPLOYEE" | "INTERN";
  id: string;
  member_id: string;
  // Stable across email changes; matches the Hub token's sub.
  person_id: string;
  full_name: string;
  email: string;
  unit_name: string;
  job_position: string;
  employee_id: string | null;
};

// Minimal active class assignment data for external consumers.
export type ClassTeacherAssignmentResponse = {
  class_id: string;
  class_name: string;
  grade_id: string;
  grade_name: string;
  // Include every grade taught by mixed-age classes.
  additional_grade_ids: string[];
  additional_grade_names: string[];
  unit_id: string | null;
  unit_name: string | null;
  academic_year_id: string;
  academic_year: string;
  academic_year_start_date: string;
  academic_year_end_date: string | null;
  role: ClassTeacherRole;
  // The subject by name, as before. `subject_id` is the subject and stays when it is renamed; `subject_name` is its name now.
  subject: string | null;
  subject_id: string | null;
  subject_name: string | null;
  // The pillar of the philosophy of the school the subject is under, or null when it is not placed.
  subject_pillar: ReportPillar | null;
  subject_is_religion: boolean;
  subject_religion_coverage_mode: SubjectReligionCoverageMode;
  subject_religion_codes: string[];
  workforce_member: ClassTeacherWorkforceMemberResponse;
  // Compatibility fields for existing employee-only consumers.
  employee_id: string | null;
  employee_email: string | null;
};

export function toClassTeacherAssignmentResponse(
  assignment: ClassTeacherAssignmentWithRelations,
): ClassTeacherAssignmentResponse {
  const workforceMember: ClassTeacherWorkforceMemberResponse = assignment.employee
    ? {
        type: "EMPLOYEE",
        id: assignment.employee.id,
        member_id: assignment.employee.id,
        person_id: assignment.employee.person_id,
        full_name: assignment.employee.person.full_name,
        email: assignment.employee.person.email,
        unit_name: assignment.employee.unit.name,
        job_position: assignment.employee.job_position.name,
        employee_id: assignment.employee.employee_id,
      }
    : {
        type: "INTERN",
        id: assignment.intern!.id,
        member_id: assignment.intern!.id,
        person_id: assignment.intern!.person_id,
        full_name: assignment.intern!.full_name,
        email: assignment.intern!.email,
        unit_name: assignment.intern!.unit.name,
        job_position: assignment.intern!.job_position.name,
        employee_id: null,
      };

  return {
    class_id: assignment.class.id,
    class_name: assignment.class.name,
    grade_id: assignment.class.grade.id,
    grade_name: assignment.class.grade.name,
    additional_grade_ids: assignment.class.additional_grades.map((entry) => entry.grade.id),
    additional_grade_names: assignment.class.additional_grades.map(
      (entry) => entry.grade.name,
    ),
    unit_id: assignment.class.grade.unit?.id ?? null,
    unit_name: assignment.class.grade.unit?.name ?? null,
    academic_year_id: assignment.class.academic_year.id,
    academic_year: assignment.class.academic_year.name,
    academic_year_start_date: new Date(assignment.class.academic_year.start_date).toISOString().slice(0, 10),
    academic_year_end_date: assignment.class.academic_year.end_date ? new Date(assignment.class.academic_year.end_date).toISOString().slice(0, 10) : null,
    role: assignment.role,
    subject: assignment.subject,
    subject_id: assignment.subject_id,
    subject_name: assignment.subject,
    subject_pillar: assignment.master_subject?.pillar ?? null,
    subject_is_religion: assignment.master_subject?.is_religion_subject ?? false,
    subject_religion_coverage_mode: assignment.master_subject?.religion_coverage_mode ?? SubjectReligionCoverageMode.ALL,
    subject_religion_codes: assignment.master_subject?.religion_codes ?? [],
    workforce_member: workforceMember,
    employee_id: assignment.employee?.id ?? null,
    employee_email: assignment.employee?.person.email ?? null,
  };
}
