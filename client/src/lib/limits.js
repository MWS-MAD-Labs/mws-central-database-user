// How long and how large what is typed may be. The same numbers as the server
// (server/src/constants/limits.ts), so a limit is met at the keyboard and not only after Save.
export const LIMITS = {
  MASTER_NAME_MAX: 50,
  GRADE_NAME_MAX: 30,
  CLASS_NAME_MAX: 30,
  APPLICATION_DESCRIPTION_MAX: 100,
  EMAIL_MAX: 50,
  EMAIL_DOMAIN: 'millennia21.id',
  CLASS_CAPACITY_MAX: 100,
  JOB_POSITION_HOLDERS_MAX: 200,
  GRADE_LEVEL_MIN: -5,
  GRADE_LEVEL_MAX: 20,
  GRADE_AGE_MIN: 3,
  GRADE_AGE_MAX: 30,
  GRADE_SUBJECTS_MAX: 60,
  ACADEMIC_YEAR_MIN: 2000,
  ACADEMIC_YEAR_MAX: 2100,
}
