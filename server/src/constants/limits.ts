// How long and how large what is typed may be. The forms in the client use the same numbers
// (client/src/lib/limits.js), so a limit is met at the keyboard and not only after Save.
export const LIMITS = {
  // Unit, building, education, job position, job level and PC activity names.
  MASTER_NAME_MAX: 50,
  RELIGION_CODES_MAX: 20,
  RELIGION_CODE_MAX: 64,
  RELIGION_NAME_MAX: 100,
  RELIGION_SORT_ORDER_MAX: 10000,
  // A height in centimetres and a weight in kilograms that a child or a teen can have; the same in the form of the admin.
  HEIGHT_CM_MIN: 30,
  HEIGHT_CM_MAX: 250,
  WEIGHT_KG_MIN: 2,
  WEIGHT_KG_MAX: 250,
  GRADE_NAME_MAX: 30,
  CLASS_NAME_MAX: 30,
  APPLICATION_DESCRIPTION_MAX: 100,
  // A whole email address, the same cap as the email of an employee or student.
  EMAIL_MAX: 50,
  // The only domain people sign in with.
  EMAIL_DOMAIN: "millennia21.id",
  CLASS_CAPACITY_MAX: 100,
  JOB_POSITION_HOLDERS_MAX: 200,
  GRADE_LEVEL_MIN: -5,
  GRADE_LEVEL_MAX: 20,
  GRADE_AGE_MIN: 3,
  GRADE_AGE_MAX: 30,
  GRADE_SUBJECTS_MAX: 60,
  IEP_CATALOG_LABEL_MAX: 200,
  IEP_CATALOG_ITEMS_MAX: 200,
  // Academic years: the year the name starts with, and the years the dates may fall in.
  ACADEMIC_YEAR_MIN: 2000,
  ACADEMIC_YEAR_MAX: 2100,
  // Special Needs profile of a student.
  SPECIAL_NEEDS_DESCRIPTION_MAX: 1000,
  SPECIAL_NEEDS_SUMMARY_MAX: 500,
  SPECIAL_NEEDS_ACCOMMODATIONS_MAX: 1000,
  HEALTH_NOTES_PER_CATEGORY_MAX: 10,
  HEALTH_MEASUREMENTS_MAX: 100,
} as const;
