export const API_SCOPES = {
  EMPLOYEES_READ: "employees:read",
  STUDENTS_READ: "students:read",
  INTERNS_READ: "interns:read",
  STUDENTS_ACADEMIC_HISTORY_READ: "students:academic_history:read",
  STUDENTS_HEALTH_READ: "students:health:read",
  STUDENTS_SPECIAL_EDUCATION_READ: "students:special_education:read",
  STUDENTS_GUARDIANS_READ: "students:guardians:read",
  STUDENTS_CONSENT_READ: "students:consent:read",
  STUDENTS_SUPPORT_CONTACTS_READ: "students:support_contacts:read",
  // Sensitive roster export fields require a dedicated scope.
  STUDENTS_ROSTER_EXPORT_READ: "students:roster_export:read",
  CLASSES_READ: "classes:read",
  CLASS_TEACHER_ASSIGNMENTS_READ: "class_teacher_assignments:read",
  // SE teacher access is student-scoped, not class-scoped.
  STUDENT_SUPPORT_ASSIGNMENTS_READ: "student_support_assignments:read",
  PC_ACTIVITY_ROOMS_READ: "pc_activity_rooms:read",
  PC_ASSIGNMENTS_READ: "pc_assignments:read",
  IEP_CATALOG_READ: "iep_catalog:read",
  APPLICATION_ENTITLEMENTS_READ: "application_entitlements:read",
  // An application publishes the permissions its code understands.
  APPLICATION_PERMISSIONS_WRITE: "application_permissions:write",
} as const;

export type ApiScopeName = (typeof API_SCOPES)[keyof typeof API_SCOPES];

// Every application connection can send permissions and check who may use the application.
export const REQUIRED_CONNECT_SCOPES: string[] = [
  API_SCOPES.APPLICATION_PERMISSIONS_WRITE,
  API_SCOPES.APPLICATION_ENTITLEMENTS_READ,
];
