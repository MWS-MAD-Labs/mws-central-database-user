import type {
  AcademicYear,
  BloodType,
  VaccineType,
  Class,
  ClassTeacherAssignment,
  ClassTeacherRole,
  ConsentRecord,
  ConsentStatus,
  Employee,
  Intern,
  Gender,
  Grade,
  HealthNote,
  HealthRecord,
  ParentGuardian,
  PassionConnectionActivity,
  Person,
  Religion,
  SpecialNeedType,
  Student,
  StudentClassEnrollment,
} from "../generated/prisma/client";
import { canonicalReligionCode, religionDisplayName } from "../utils/religion-code";
import {
  ConsentType,
  HealthNoteCategory,
  ParentType,
  PCDay,
  StudentStatus,
} from "../generated/prisma/client";

export type StudentLookupRequest = {
  id?: string;
  nis?: string;
  email?: string;
};

export type StudentListRequest = {
  page: number;
  size: number;
  status?: StudentStatus;
  current_grade_id?: string;
  current_class_id?: string;
  academic_year_id?: string;
};

// External student profile excludes sensitive and administrative fields.
export type StudentLookupResponse = {
  id: string;
  // Person.id - see the matching note in EmployeeLookupResponse.
  person_id: string;
  nis: string | null;
  nisn: string | null;
  full_name: string;
  nick_name: string;
  email: string;
  gender: Gender;
  status: StudentStatus;
  current_grade_id: string;
  current_grade: string;
  current_class_id: string | null;
  current_class: string | null;
  religion_code: string;
  religion_name: string;
  religion_other_name: string | null;
};

export type StudentLookupPerson = Person & {
  student:
    | (Student & {
        current_grade: Grade;
        current_class: Class | null;
      })
    | null;
};

export function toStudentLookupResponse(
  person: StudentLookupPerson,
  masterReligionName?: string,
): StudentLookupResponse {
  const student = person.student!;
  const religionCode = canonicalReligionCode(person.religion, person.religion_other);

  return {
    id: student.id,
    person_id: person.id,
    nis: student.nis,
    nisn: student.nisn,
    full_name: person.full_name,
    nick_name: person.nick_name,
    email: person.email,
    gender: person.gender,
    status: student.status,
    current_grade_id: student.current_grade_id,
    current_grade: student.current_grade.name,
    current_class_id: student.current_class_id,
    current_class: student.current_class?.name ?? null,
    religion_code: religionCode,
    religion_name: religionDisplayName(
      religionCode,
      masterReligionName ?? person.religion_other,
    ),
    religion_other_name: person.religion_other,
  };
}

// One item of the internal student list: the profile, plus when the current enrollment began.
export type StudentListItemResponse = StudentLookupResponse & {
  enrollment_start_date: string | null;
};

export type SpecialEducationStudentResponse = {
  id: string;
  person_id: string;
  nis: string | null;
  full_name: string;
  nick_name: string;
  email: string;
  current_grade_id: string;
  current_grade: string;
  current_class_id: string;
  current_class: string;
  need_types: SpecialNeedType[];
  learning_support_summary: string | null;
  accommodations: string | null;
  // What the IEP shows about the student. Address and phone are the primary parent's.
  birth_date: string;
  address: string | null;
  phone: string | null;
  // The people of the unit that sign an IEP; null when the unit has no one in that position.
  team: { principal: IepTeamPerson | null; se_head: IepTeamPerson | null };
  updated_at: string;
};

export type IepTeamPerson = { person_id: string; full_name: string };

// A parent or guardian a Central student has an email for. The address stays in Central, and so does the phone unless the client also holds the student
// scope: then `phone` is the number of the parent (null when there is none).
export type GuardianContactResponse = {
  id: string;
  student_id: string;
  full_name: string;
  email: string;
  type: ParentType;
  is_primary: boolean;
  phone?: string | null;
};

export type StudentListPerson = StudentLookupPerson & {
  student: NonNullable<StudentLookupPerson["student"]> & {
    enrollments: Pick<StudentClassEnrollment, "start_date">[];
  };
};

export function toStudentListItem(
  person: StudentListPerson,
  masterReligionName?: string,
): StudentListItemResponse {
  return {
    ...toStudentLookupResponse(person, masterReligionName),
    enrollment_start_date:
      person.student.enrollments[0]?.start_date?.toISOString() ?? null,
  };
}

// Minimal active teacher contacts for external consumers.
export type StudentSupportContactsResponse = {
  current_class: string | null;
  teachers: {
    name: string;
    email: string;
    role: ClassTeacherRole;
    subject: string | null;
  }[];
};

export type ClassTeacherAssignmentWithEmployee = ClassTeacherAssignment & {
  employee: (Employee & { person: Person }) | null;
  intern: Intern | null;
};

export function toStudentSupportContactsResponse(
  currentClassName: string | null,
  assignments: ClassTeacherAssignmentWithEmployee[],
): StudentSupportContactsResponse {
  return {
    current_class: currentClassName,
    teachers: assignments.map((a) => ({
      name: a.employee?.person.full_name ?? a.intern?.full_name ?? "",
      email: a.employee?.person.email ?? a.intern?.email ?? "",
      role: a.role,
      subject: a.subject,
    })),
  };
}

// External enrollment history excludes internal foreign keys.
export type StudentAcademicHistoryEntry = {
  academic_year: string;
  grade_level: string;
  class_name: string;
  enrollment_status: string;
  start_date: string | null;
  end_date: string | null;
};

export type EnrollmentWithNames = StudentClassEnrollment & {
  academic_year: { name: string };
};

export function toStudentAcademicHistoryEntry(
  enrollment: EnrollmentWithNames,
): StudentAcademicHistoryEntry {
  return {
    academic_year: enrollment.academic_year.name,
    grade_level: enrollment.grade_level,
    class_name: enrollment.class_name_snapshot,
    enrollment_status: enrollment.enrollment_status,
    start_date: enrollment.start_date
      ? enrollment.start_date.toISOString()
      : null,
    end_date: enrollment.end_date ? enrollment.end_date.toISOString() : null,
  };
}

// Minimal health response guarded by a dedicated scope.
export type StudentHealthResponse = {
  // Latest change across the health record, health notes, and vaccination records.
  updated_at: string | null;
  blood_type: BloodType | null;
  needs_assistance: boolean;
  // The last measure, or null before it is taken.
  height_cm: number | null;
  weight_kg: number | null;
  bmi: number | null;
  measurements: Array<{
    id: string;
    measured_at: string;
    height_cm: number | null;
    weight_kg: number | null;
    bmi: number | null;
    corrects_measurement_id: string | null;
  }>;
  // Every vaccine the school asks for, with whether the student has had it.
  vaccines: Array<{ vaccine_type: VaccineType; received: boolean }>;
  notes: Array<{
    category: string;
    description: string;
    status: string;
  }>;
};

// Consent status only, no attachment metadata - a consuming app checking
// "has this been signed" doesn't need the file itself.
export type StudentConsentStatusEntry = {
  consent_type: ConsentType;
  status: ConsentStatus;
};

export function toStudentConsentStatusEntry(
  consent: ConsentRecord,
): StudentConsentStatusEntry {
  return {
    consent_type: consent.consent_type,
    status: consent.status,
  };
}

// Roster export has a dedicated scope because it combines separately protected fields.
export type StudentRosterExportRequest = {
  status?: StudentStatus;
};

export type StudentRosterExportRow = {
  nis: string | null;
  legacy_nis: string | null;
  nisn: string | null;
  legacy_nisn: string | null;
  photo_url: string | null;
  full_name: string;
  nick_name: string;
  gender: Gender;
  status: StudentStatus;
  email: string;
  // Current grade and class are null unless the student is active.
  current_grade: string | null;
  current_class: string | null;
  join_academic_year: string;
  join_grade: string;
  leave_year: string | null;
  graduation_grade: string | null;
  // Old sheet's "SN" is a checkbox (TRUE/FALSE), not free text.
  sn: boolean;
  previous_school: string | null;
  religion: Religion;
  religion_other: string | null;
  birth_place: string;
  birth_date: string;
  father_name: string | null;
  mother_name: string | null;
  father_phone: string | null;
  father_legacy_phone: string | null;
  father_email: string | null;
  mother_phone: string | null;
  mother_legacy_phone: string | null;
  mother_email: string | null;
  // From whichever parent is flagged is_primary, falling back to
  // Father then Mother when no parent is marked primary.
  address: string | null;
  health_information: string | null;
  blood_type: BloodType | null;
  special_needs: string | null;
  // Null distinguishes missing consent data from an explicit non-signed status.
  media_consent_status: ConsentStatus | null;
  parent_consent_status: ConsentStatus | null;
  pc_monday: string | null;
  pc_tuesday: string | null;
  pc_wednesday: string | null;
  pc_thursday: string | null;
};

export type StudentRosterExportPerson = Person & {
  student: Student & {
    current_grade: Grade;
    current_class: Class | null;
    join_academic_year: AcademicYear;
    join_grade: Grade;
    parents: ParentGuardian[];
    health: HealthRecord | null;
    health_notes: HealthNote[];
    consents: ConsentRecord[];
    pc: (PassionConnectionActivity & { activity: { name: string } })[];
  };
};

function findParentByType(parents: ParentGuardian[], type: ParentType) {
  return parents.find((parent) => parent.type === type) ?? null;
}

function joinHealthNoteDescriptions(
  notes: HealthNote[],
  category: HealthNoteCategory,
): string | null {
  const descriptions = notes
    .filter((note) => note.category === category)
    .map((note) => note.description);
  return descriptions.length > 0 ? descriptions.join("; ") : null;
}

function pcActivityNameForDay(
  activities: (PassionConnectionActivity & { activity: { name: string } })[],
  day: PCDay,
): string | null {
  return activities.find((a) => a.day === day)?.activity.name ?? null;
}

export function toStudentRosterExportRow(
  person: StudentRosterExportPerson,
  photoUrl: string | null,
): StudentRosterExportRow {
  const student = person.student;
  const isActive = student.status === StudentStatus.ACTIVE;
  const father = findParentByType(student.parents, ParentType.FATHER);
  const mother = findParentByType(student.parents, ParentType.MOTHER);
  const primaryParent =
    student.parents.find((parent) => parent.is_primary) ?? father ?? mother;
  const mediaConsent = student.consents.find(
    (consent) => consent.consent_type === ConsentType.MEDIA_CONSENT,
  );
  const parentConsent = student.consents.find(
    (consent) => consent.consent_type === ConsentType.PARENT_CONSENT,
  );

  return {
    nis: student.nis,
    legacy_nis: student.legacy_nis,
    nisn: student.nisn,
    legacy_nisn: student.legacy_nisn,
    photo_url: photoUrl,
    full_name: person.full_name,
    nick_name: person.nick_name,
    gender: person.gender,
    status: student.status,
    email: person.email,
    current_grade: isActive ? student.current_grade.name : null,
    current_class: isActive ? (student.current_class?.name ?? null) : null,
    join_academic_year: student.join_academic_year.name,
    join_grade: student.join_grade.name,
    leave_year: student.leave_year,
    graduation_grade: student.graduation_grade,
    sn: student.sn,
    previous_school: student.previous_school,
    religion: person.religion,
    religion_other: person.religion_other,
    birth_place: person.birth_place,
    birth_date: person.birth_date.toISOString(),
    father_name: father?.full_name ?? null,
    mother_name: mother?.full_name ?? null,
    father_phone: father?.phone ?? null,
    father_legacy_phone: father?.legacy_phone ?? null,
    father_email: father?.email ?? null,
    mother_phone: mother?.phone ?? null,
    mother_legacy_phone: mother?.legacy_phone ?? null,
    mother_email: mother?.email ?? null,
    address: primaryParent?.address ?? null,
    health_information: joinHealthNoteDescriptions(
      student.health_notes,
      HealthNoteCategory.HEALTH_INFO,
    ),
    blood_type: student.health?.blood_type ?? null,
    special_needs: joinHealthNoteDescriptions(
      student.health_notes,
      HealthNoteCategory.SPECIAL_NEEDS,
    ),
    media_consent_status: mediaConsent?.status ?? null,
    parent_consent_status: parentConsent?.status ?? null,
    pc_monday: pcActivityNameForDay(student.pc, PCDay.MONDAY),
    pc_tuesday: pcActivityNameForDay(student.pc, PCDay.TUESDAY),
    pc_wednesday: pcActivityNameForDay(student.pc, PCDay.WEDNESDAY),
    pc_thursday: pcActivityNameForDay(student.pc, PCDay.THURSDAY),
  };
}
