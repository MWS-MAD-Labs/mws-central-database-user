import {
  AcademicYearStatus,
  AuditAction,
  AuditSource,
  ClassStatus,
  ConsentType,
  EmployeeStatus,
  EnrollmentStatus,
  ParentType,
  PersonType,
  StudentStatus,
  VaccineType,
  type Prisma,
} from "../generated/prisma/client";
import { API_SCOPES } from "../constants/api-scopes";
import { prismaClient } from "../lib/prisma";
import { LIMITS } from "../constants/limits";
import { IEP_TEAM_POSITIONS } from "../constants/iep-team-positions";
import { ResponseError } from "../error/response-error";
import type { AuditRequestContext } from "../model/audit-log-model";
import { paginate, type Pageable } from "../model/page-model";
import {
  toStudentAcademicHistoryEntry,
  toStudentConsentStatusEntry,
  toStudentListItem,
  toStudentLookupResponse,
  toStudentRosterExportRow,
  toStudentSupportContactsResponse,
  type StudentAcademicHistoryEntry,
  type StudentConsentStatusEntry,
  type StudentHealthResponse,
  type StudentListRequest,
  type StudentListItemResponse,
  type StudentListPerson,
  type StudentLookupPerson,
  type StudentLookupRequest,
  type StudentLookupResponse,
  type StudentRosterExportPerson,
  type StudentRosterExportRequest,
  type StudentRosterExportRow,
  type StudentSupportContactsResponse,
  type IepTeamPerson,
  type SpecialEducationStudentResponse,
  type GuardianContactResponse,
} from "../model/student-api-model";
import type { ApiClientVariables } from "../type/hono-context";
import { AuditService } from "./audit-service";
import { resolveStudentPhotoUrl } from "./student-photo-service";
import { StudentApiValidation } from "../validation/student-api-validation";
import { Validation } from "../validation/validation";
import { withLookupCache } from "../lib/lookup-cache";
import { canonicalReligionCode } from "../utils/religion-code";

export class StudentApiService {
  private static bmi(heightCm: number | null, weightKg: number | null): number | null {
    if (!heightCm || !weightKg) return null;
    return Math.round((weightKg / (heightCm / 100) ** 2) * 10) / 10;
  }

  private static async religionNamesFor(
    persons: Pick<StudentLookupPerson, "religion" | "religion_other">[],
  ): Promise<Map<string, string>> {
    const codes = [
      ...new Set(
        persons.map((person) => canonicalReligionCode(person.religion, person.religion_other)),
      ),
    ];
    if (codes.length === 0) return new Map();

    const religions = await prismaClient.masterReligion.findMany({
      where: { code: { in: codes } },
      select: { code: true, name: true },
    });
    return new Map(religions.map((religion) => [religion.code, religion.name]));
  }

  static async listSpecialEducation(
    _client: ApiClientVariables,
    request: StudentListRequest,
    _context: AuditRequestContext = {},
  ): Promise<Pageable<SpecialEducationStudentResponse>> {
    const listRequest = Validation.validate(StudentApiValidation.LIST, request);
    const where: Prisma.StudentWhereInput = {
      deleted_at: null,
      status: StudentStatus.ACTIVE,
      sn: true,
      // Only profiled students are eligible; a bare legacy flag is not enough.
      special_needs_profile: { deleted_at: null },
      // The same class rule as the SE assignment gate: an active class.
      current_class_id: { not: null },
      current_class: { status: ClassStatus.ACTIVE },
      ...(listRequest.current_grade_id ? { current_grade_id: listRequest.current_grade_id } : {}),
      ...(listRequest.current_class_id ? { current_class_id: listRequest.current_class_id } : {}),
    };
    const response = await paginate(listRequest.page, listRequest.size, {
      count: () => prismaClient.student.count({ where }),
      findMany: () => prismaClient.student.findMany({
        where,
        take: listRequest.size,
        skip: (listRequest.page - 1) * listRequest.size,
        orderBy: [{ person: { full_name: "asc" } }, { id: "asc" }],
        include: {
          person: true,
          current_grade: true,
          current_class: true,
          special_needs_profile: { include: { needs: true } },
        },
      }).then(async (students) => {
        const contacts = await StudentApiService.profileOf(students);
        return students.map((student) => ({
        id: student.id,
        person_id: student.person_id,
        nis: student.nis,
        full_name: student.person.full_name,
        nick_name: student.person.nick_name,
        email: student.person.email,
        current_grade_id: student.current_grade_id,
        current_grade: student.current_grade.name,
        current_class_id: student.current_class_id!,
        current_class: student.current_class!.name,
        need_types: student.special_needs_profile!.needs.map((need) => need.need_type),
        learning_support_summary: student.special_needs_profile?.learning_support_summary ?? null,
        accommodations: student.special_needs_profile?.accommodations ?? null,
        ...contacts.get(student.id)!,
        updated_at: student.updated_at.toISOString(),
      }));
      }),
    });
    await AuditService.record({
      action: AuditAction.API_ACCESS,
      source: AuditSource.API,
      api_client_id: _client.clientId,
      entity_type: "Student",
      new_values: { resource: "SpecialEducationRoster", result_count: response.data.length },
      ip_address: _context.ip_address,
      user_agent: _context.user_agent,
    });
    return response;
  }

  // Birth date, the primary parent's address and phone, and the principal and SE coordinator of the unit of the grade.
  // Parents and employees are read once for the whole page.
  private static async profileOf(
    students: { id: string; person: { birth_date: Date }; current_grade: { unit_id: string } }[],
  ): Promise<Map<string, Pick<SpecialEducationStudentResponse, "birth_date" | "address" | "phone" | "team">>> {
    const parents = await prismaClient.parentGuardian.findMany({
      where: { student_id: { in: students.map((student) => student.id) }, deleted_at: null },
      orderBy: { created_at: "asc" },
    });
    const units = [...new Set(students.map((student) => student.current_grade.unit_id))];
    const staff = await prismaClient.employee.findMany({
      where: {
        unit_id: { in: units },
        status: EmployeeStatus.ACTIVE,
        job_position: { name: { in: Object.values(IEP_TEAM_POSITIONS) } },
      },
      select: { unit_id: true, person: { select: { id: true, full_name: true } }, job_position: { select: { name: true } } },
      orderBy: { person: { full_name: "asc" } },
    });
    const personIn = (unitId: string, position: string): IepTeamPerson | null => {
      const found = staff.find((entry) => entry.unit_id === unitId && entry.job_position.name === position);
      return found ? { person_id: found.person.id, full_name: found.person.full_name } : null;
    };
    return new Map(
      students.map((student) => {
        const own = parents.filter((parent) => parent.student_id === student.id);
        // The primary parent, else the father, else the mother.
        const parent = own.find((entry) => entry.is_primary) ?? own.find((entry) => entry.type === ParentType.FATHER) ?? own.find((entry) => entry.type === ParentType.MOTHER) ?? null;
        const unitId = student.current_grade.unit_id;
        return [
          student.id,
          {
            birth_date: student.person.birth_date.toISOString(),
            address: parent?.address ?? null,
            phone: parent?.phone ?? parent?.legacy_phone ?? null,
            team: {
              principal: personIn(unitId, IEP_TEAM_POSITIONS.principal),
              se_head: personIn(unitId, IEP_TEAM_POSITIONS.se_head),
            },
          },
        ];
      }),
    );
  }

  // The parents and guardians of active students that have an email, so another app can send them a code.
  static async listGuardians(
    client: ApiClientVariables,
    request: Pick<StudentListRequest, "page" | "size">,
    context: AuditRequestContext = {},
  ): Promise<Pageable<GuardianContactResponse>> {
    const listRequest = Validation.validate(StudentApiValidation.PAGE, request);
    const where: Prisma.ParentGuardianWhereInput = {
      deleted_at: null,
      AND: [{ email: { not: null } }, { email: { not: "" } }],
      student: { deleted_at: null, status: StudentStatus.ACTIVE },
    };
    // The number of a parent is given only to a client that may read the students, not to one that only has the guardians scope.
    const withPhone = client.scopes.includes(API_SCOPES.STUDENTS_READ);
    const response = await paginate(listRequest.page, listRequest.size, {
      count: () => prismaClient.parentGuardian.count({ where }),
      findMany: () =>
        prismaClient.parentGuardian
          .findMany({
            where,
            orderBy: [{ student_id: "asc" }, { is_primary: "desc" }, { id: "asc" }],
            take: listRequest.size,
            skip: (listRequest.page - 1) * listRequest.size,
          })
          .then((rows) =>
            rows.map((row) => ({
              id: row.id,
              student_id: row.student_id,
              full_name: row.full_name,
              email: row.email!.trim().toLowerCase(),
              type: row.type,
              is_primary: row.is_primary,
              ...(withPhone ? { phone: (row.phone ?? row.legacy_phone)?.trim() || null } : {}),
            })),
          ),
    });
    await AuditService.record({
      action: AuditAction.API_ACCESS,
      source: AuditSource.API,
      api_client_id: client.clientId,
      entity_type: "Student",
      new_values: { resource: "GuardianContacts", result_count: response.data.length },
      ip_address: context.ip_address,
      user_agent: context.user_agent,
    });
    return response;
  }

  static async lookup(
    client: ApiClientVariables,
    request: StudentLookupRequest,
    context: AuditRequestContext = {},
  ): Promise<StudentLookupResponse> {
    const lookupRequest = Validation.validate(
      StudentApiValidation.LOOKUP,
      request,
    );

    const { value: person, cached } = await withLookupCache(
      "student",
      [lookupRequest.email, lookupRequest.nis, lookupRequest.id],
      async () =>
        (await prismaClient.person.findFirst({
          where: {
            person_type: PersonType.STUDENT,
            deleted_at: null,
            // Legacy emails may not be stored lowercase.
            ...(lookupRequest.email
              ? { email: { equals: lookupRequest.email, mode: "insensitive" } }
              : {}),
            student: {
              // Registered students may authenticate before class assignment.
              status: { in: [StudentStatus.REGISTERED, StudentStatus.ACTIVE] },
              deleted_at: null,
              ...(lookupRequest.id ? { id: lookupRequest.id } : {}),
              ...(lookupRequest.nis ? { nis: lookupRequest.nis } : {}),
            },
          },
          include: {
            student: { include: { current_grade: true, current_class: true } },
          },
        })) as StudentLookupPerson | null,
      // See the matching note in EmployeeApiService.lookup() - id-based
      // lookups are a re-verification path and always skip the cache.
      { skipCache: Boolean(lookupRequest.id) },
    );

    // Audit only cache misses to avoid duplicate access records.
    if (!cached) {
      await AuditService.record({
        action: AuditAction.API_ACCESS,
        source: AuditSource.API,
        api_client_id: client.clientId,
        entity_type: "Student",
        entity_id: person?.student?.id,
        new_values: {
          requested_id: lookupRequest.id ?? null,
          requested_nis: lookupRequest.nis ?? null,
          requested_email: lookupRequest.email ?? null,
          found: person !== null,
          full_name: person?.full_name ?? null,
        },
        ip_address: context.ip_address,
        user_agent: context.user_agent,
      });
    }

    if (!person || !person.student) {
      throw new ResponseError(404, "Student not found");
    }

    const religionNames = await StudentApiService.religionNamesFor([person]);
    const religionCode = canonicalReligionCode(person.religion, person.religion_other);
    return toStudentLookupResponse(person, religionNames.get(religionCode));
  }

  static async list(
    client: ApiClientVariables,
    request: StudentListRequest,
    context: AuditRequestContext = {},
  ): Promise<Pageable<StudentListItemResponse>> {
    const listRequest = Validation.validate(StudentApiValidation.LIST, request);

    // Full lifecycle states require an explicit status filter.
    const studentFilters: Prisma.StudentWhereInput = {
      deleted_at: null,
      status: listRequest.status ?? StudentStatus.ACTIVE,
    };
    if (listRequest.current_grade_id)
      studentFilters.current_grade_id = listRequest.current_grade_id;
    if (listRequest.current_class_id)
      studentFilters.current_class_id = listRequest.current_class_id;
    if (listRequest.academic_year_id)
      studentFilters.enrollments = {
        some: {
          academic_year_id: listRequest.academic_year_id,
          enrollment_status: EnrollmentStatus.ACTIVE,
          deleted_at: null,
        },
      };

    const whereClause: Prisma.PersonWhereInput = {
      person_type: PersonType.STUDENT,
      deleted_at: null,
      student: studentFilters,
    };

    // Routine list syncs rely on api_clients.last_used_at, not per-call audits.
    return paginate(listRequest.page, listRequest.size, {
      count: () => prismaClient.person.count({ where: whereClause }),
      findMany: () =>
        prismaClient.person
          .findMany({
            where: whereClause,
            take: listRequest.size,
            skip: (listRequest.page - 1) * listRequest.size,
            orderBy: { created_at: "desc" },
            include: {
              student: {
                include: {
                  current_grade: true,
                  current_class: true,
                  // The newest active enrollment is the one the student is in now.
                  enrollments: {
                    where: {
                      enrollment_status: EnrollmentStatus.ACTIVE,
                      deleted_at: null,
                    },
                    // Two rows can share a created_at to the millisecond, so the start date settles the tie.
                    orderBy: [{ created_at: "desc" }, { start_date: "desc" }],
                    take: 1,
                    select: { start_date: true },
                  },
                },
              },
            },
          })
          .then(async (persons) => {
            const studentPersons = persons as StudentListPerson[];
            const religionNames = await StudentApiService.religionNamesFor(studentPersons);
            return studentPersons.map((person) =>
              toStudentListItem(
                person,
                religionNames.get(
                  canonicalReligionCode(person.religion, person.religion_other),
                ),
              ),
            );
          }),
    });
  }

  static async getConsentStatus(
    client: ApiClientVariables,
    studentId: string,
    context: AuditRequestContext = {},
  ): Promise<StudentConsentStatusEntry[]> {
    const student = await prismaClient.student.findFirst({
      where: { id: studentId, deleted_at: null },
      include: { person: { select: { full_name: true } } },
    });

    await AuditService.record({
      action: AuditAction.API_ACCESS,
      source: AuditSource.API,
      api_client_id: client.clientId,
      // Preserve the requested ID in audits even when no student is found.
      entity_type: "Student",
      entity_id: studentId,
      new_values: {
        resource: "ConsentStatus",
        requested_student_id: studentId,
        found: student !== null,
        full_name: student?.person.full_name ?? null,
      },
      ip_address: context.ip_address,
      user_agent: context.user_agent,
    });

    if (!student) {
      throw new ResponseError(404, "Student not found");
    }

    const consents = await prismaClient.consentRecord.findMany({
      where: { student_id: studentId, deleted_at: null },
      orderBy: { created_at: "asc" },
    });

    return consents.map(toStudentConsentStatusEntry);
  }

  static async getAcademicHistory(
    client: ApiClientVariables,
    studentId: string,
    context: AuditRequestContext = {},
  ): Promise<StudentAcademicHistoryEntry[]> {
    const student = await prismaClient.student.findFirst({
      where: { id: studentId, deleted_at: null },
      include: { person: { select: { full_name: true } } },
    });

    await AuditService.record({
      action: AuditAction.API_ACCESS,
      source: AuditSource.API,
      api_client_id: client.clientId,
      entity_type: "Student",
      entity_id: studentId,
      new_values: {
        requested_student_id: studentId,
        found: student !== null,
        full_name: student?.person.full_name ?? null,
      },
      ip_address: context.ip_address,
      user_agent: context.user_agent,
    });

    if (!student) {
      throw new ResponseError(404, "Student not found");
    }

    const enrollments = await prismaClient.studentClassEnrollment.findMany({
      where: { student_id: studentId, deleted_at: null },
      include: { academic_year: { select: { name: true } } },
      orderBy: { created_at: "asc" },
    });

    return enrollments.map(toStudentAcademicHistoryEntry);
  }

  static async getHealth(
    client: ApiClientVariables,
    studentId: string,
    context: AuditRequestContext = {},
  ): Promise<StudentHealthResponse> {
    const student = await prismaClient.student.findFirst({
      where: { id: studentId, deleted_at: null },
      include: { person: { select: { full_name: true } } },
    });

    if (!student) {
      await AuditService.record({
        action: AuditAction.ACCESS_HEALTH_DATA,
        source: AuditSource.API,
        entity_type: "Student",
        entity_id: studentId,
        api_client_id: client.clientId,
        new_values: { resource: "HealthRecord", found: false },
        ip_address: context.ip_address,
        user_agent: context.user_agent,
      });
      throw new ResponseError(404, "Student not found");
    }

    const [healthRecord, healthNotes, vaccineRecords, measurements] = await Promise.all([
      prismaClient.healthRecord.findFirst({
        where: { student_id: studentId, deleted_at: null },
      }),
      prismaClient.healthNote.findMany({
        where: { student_id: studentId, deleted_at: null },
      }),
      prismaClient.vaccineRecord.findMany({
        where: { student_id: studentId, deleted_at: null },
        select: { vaccine_type: true, received: true, updated_at: true },
      }),
      prismaClient.healthMeasurement.findMany({
        where: { student_id: studentId },
        orderBy: [{ measured_at: "desc" }, { created_at: "desc" }],
        take: LIMITS.HEALTH_MEASUREMENTS_MAX,
        select: { id: true, measured_at: true, height_cm: true, weight_kg: true, bmi: true, corrects_measurement_id: true },
      }),
    ]);

    await AuditService.record({
      action: AuditAction.ACCESS_HEALTH_DATA,
      source: AuditSource.API,
      entity_type: "Student",
      entity_id: studentId,
      api_client_id: client.clientId,
      new_values: {
        resource: "HealthRecord",
        found: true,
        full_name: student.person.full_name,
      },
      ip_address: context.ip_address,
      user_agent: context.user_agent,
    });

    const sourceDates = [
      healthRecord?.updated_at ?? null,
      ...healthNotes.map((note) => note.updated_at),
      ...vaccineRecords.map((record) => record.updated_at),
    ].filter((value): value is Date => value !== null);
    const updatedAt = sourceDates.length > 0
      ? new Date(Math.max(...sourceDates.map((value) => value.getTime())))
      : null;

    return {
      updated_at: updatedAt?.toISOString() ?? null,
      blood_type: healthRecord?.blood_type ?? null,
      needs_assistance: healthRecord?.needs_assistance ?? false,
      height_cm: healthRecord?.height_cm == null ? null : Number(healthRecord.height_cm),
      weight_kg: healthRecord?.weight_kg == null ? null : Number(healthRecord.weight_kg),
      bmi: StudentApiService.bmi(
        healthRecord?.height_cm == null ? null : Number(healthRecord.height_cm),
        healthRecord?.weight_kg == null ? null : Number(healthRecord.weight_kg),
      ),
      measurements: measurements.map((measurement) => ({ id: measurement.id, measured_at: measurement.measured_at.toISOString().slice(0, 10), height_cm: measurement.height_cm === null ? null : Number(measurement.height_cm), weight_kg: measurement.weight_kg === null ? null : Number(measurement.weight_kg), bmi: measurement.bmi === null ? null : Number(measurement.bmi), corrects_measurement_id: measurement.corrects_measurement_id })),
      vaccines: Object.values(VaccineType).map((vaccine_type) => ({ vaccine_type, received: vaccineRecords.some((record) => record.vaccine_type === vaccine_type && record.received) })),
      notes: healthNotes.map((note) => ({
        category: note.category,
        description: note.description,
        status: note.status,
      })),
    };
  }

  static async getSupportContacts(
    client: ApiClientVariables,
    email: string,
    context: AuditRequestContext = {},
  ): Promise<StudentSupportContactsResponse> {
    const person = await prismaClient.person.findFirst({
      where: {
        // Legacy emails may not be stored lowercase.
        email: { equals: email, mode: "insensitive" },
        person_type: PersonType.STUDENT,
        deleted_at: null,
        student: { status: StudentStatus.ACTIVE, deleted_at: null },
      },
      include: { student: { include: { current_class: true } } },
    });

    if (!person || !person.student) {
      await AuditService.record({
        action: AuditAction.API_ACCESS,
        source: AuditSource.API,
        api_client_id: client.clientId,
        entity_type: "Student",
        new_values: { resource: "SupportContacts", email, found: false },
        ip_address: context.ip_address,
        user_agent: context.user_agent,
      });
      throw new ResponseError(404, "Student not found");
    }

    const student = person.student;
    const assignments = student.current_class_id
      ? await prismaClient.classTeacherAssignment.findMany({
          where: {
            class_id: student.current_class_id,
            end_date: null,
            deleted_at: null,
          },
          include: { employee: { include: { person: true } }, intern: true },
        })
      : [];

    await AuditService.record({
      action: AuditAction.API_ACCESS,
      source: AuditSource.API,
      api_client_id: client.clientId,
      entity_type: "Student",
      entity_id: student.id,
      new_values: {
        resource: "SupportContacts",
        email,
        found: true,
        full_name: person.full_name,
        current_class_id: student.current_class_id,
        teacher_count: assignments.length,
      },
      ip_address: context.ip_address,
      user_agent: context.user_agent,
    });

    return toStudentSupportContactsResponse(
      student.current_class?.name ?? null,
      assignments,
    );
  }

  // Full, flat roster export guarded by its dedicated API scope.
  static async rosterExport(
    client: ApiClientVariables,
    request: StudentRosterExportRequest,
    context: AuditRequestContext = {},
  ): Promise<StudentRosterExportRow[]> {
    const exportRequest = Validation.validate(
      StudentApiValidation.ROSTER_EXPORT,
      request,
    );
    // Include all lifecycle states unless the caller filters status.
    const statusFilter = exportRequest.status;

    const persons = (await prismaClient.person.findMany({
      where: {
        person_type: PersonType.STUDENT,
        deleted_at: null,
        student: {
          deleted_at: null,
          ...(statusFilter ? { status: statusFilter } : {}),
        },
      },
      orderBy: { full_name: "asc" },
      include: {
        student: {
          include: {
            current_grade: true,
            current_class: true,
            join_academic_year: true,
            join_grade: true,
            parents: { where: { deleted_at: null } },
            health: true,
            health_notes: { where: { deleted_at: null } },
            consents: {
              where: {
                deleted_at: null,
                consent_type: {
                  in: [ConsentType.MEDIA_CONSENT, ConsentType.PARENT_CONSENT],
                },
              },
            },
            // Export only the active year's PC assignments.
            pc: {
              where: {
                deleted_at: null,
                academic_year: { status: AcademicYearStatus.ACTIVE },
              },
              include: { activity: true },
            },
          },
        },
      },
    })) as StudentRosterExportPerson[];

    // Presign in bounded batches; a failed photo must not fail the export.
    const PHOTO_RESOLVE_BATCH_SIZE = 25;
    const rows: StudentRosterExportRow[] = [];
    for (let i = 0; i < persons.length; i += PHOTO_RESOLVE_BATCH_SIZE) {
      const batch = persons.slice(i, i + PHOTO_RESOLVE_BATCH_SIZE);
      const batchRows = await Promise.all(
        batch.map(async (person) => {
          // Prefer the permanent Drive link, then use a short-lived MinIO URL.
          const photoUrl =
            person.photo_url ??
            (await resolveStudentPhotoUrl(person.photo_object_key, null).catch(
              () => null,
            ));
          return toStudentRosterExportRow(person, photoUrl);
        }),
      );
      rows.push(...batchRows);
    }

    await AuditService.record({
      action: AuditAction.EXPORT_DATA,
      source: AuditSource.API,
      api_client_id: client.clientId,
      new_values: {
        resource: "StudentRosterExport",
        status_filter: statusFilter ?? "ALL",
        row_count: rows.length,
      },
      ip_address: context.ip_address,
      user_agent: context.user_agent,
    });

    await prismaClient.syncLog.create({
      data: {
        source: `api_client:${client.clientName}`,
        total_rows: rows.length,
        synced_rows: rows.length,
        created_by: client.clientId,
      },
    });

    return rows;
  }
}
