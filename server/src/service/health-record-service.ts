import {
  AdminRole,
  AuditAction,
  AuditSource,
  type AdminUser,
} from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { ResponseError } from "../error/response-error";
import type { AuditRequestContext } from "../model/audit-log-model";
import {
  toHealthRecordAuditSnapshot,
  toHealthRecordResponse,
  type CreateHealthRecordRequest,
  type DeleteHealthRecordRequest,
  type GetHealthRecordRequest,
  type HealthRecordResponse,
  type RestoreHealthRecordRequest,
  type UpdateHealthRecordRequest,
} from "../model/health-record-model";
import { toHealthMeasurementAuditSnapshot } from "../model/health-measurement-model";
import { AuditService } from "./audit-service";
import { withLookupCache } from "../lib/lookup-cache";
import { assertCanWriteNow } from "../utils/office-hours";
import {
  assertCanViewStudentInScope,
  assertCanViewSensitiveData,
  assertStudentInAdminUnit,
} from "../utils/sensitive-data";
import { getUniqueConstraintFields } from "../utils/prisma-error";
import { HealthRecordValidation } from "../validation/health-record-validation";
import { Validation } from "../validation/validation";

const DUPLICATE_HEALTH_RECORD_MESSAGE =
  "A health record already exists for this student.";

const bmiOf = (height: number | null, weight: number | null) => {
  if (!height || !weight) return null;
  return Math.round((weight / (height / 100) ** 2) * 10) / 10;
};

function rethrowAsFriendlyHealthRecordConflict(error: unknown): never {
  const fields = getUniqueConstraintFields(error);
  if (fields?.includes("student_id")) {
    throw new ResponseError(400, DUPLICATE_HEALTH_RECORD_MESSAGE);
  }
  throw error;
}

async function recordUnauthorizedHealthRecordAction(
  admin: AdminUser,
  action: string,
  context: AuditRequestContext,
  studentId?: string,
): Promise<void> {
  await AuditService.record({
    action: AuditAction.UNAUTHORIZED_ACCESS,
    source: AuditSource.UI,
    admin_id: admin.id,
    entity_type: "Student",
    entity_id: studentId,
    new_values: {
      reason: `blocked health record ${action}`,
      ...(studentId ? { student_id: studentId } : {}),
    },
    ip_address: context.ip_address,
    user_agent: context.user_agent,
  });
}

async function assertWriteAllowed(
  admin: AdminUser,
  action: string,
  context: AuditRequestContext,
  now: Date,
  studentId?: string,
): Promise<void> {
  if (admin.role === AdminRole.VIEWER) {
    await recordUnauthorizedHealthRecordAction(
      admin,
      action,
      context,
      studentId,
    );
    throw new ResponseError(403, "Forbidden: Viewer cannot modify data");
  }
  if (admin.role === AdminRole.DATABASE_ADMIN) {
    if (!admin.can_write_student_data) {
      await recordUnauthorizedHealthRecordAction(
        admin,
        action,
        context,
        studentId,
      );
      throw new ResponseError(
        403,
        "Forbidden: You don't have permission to write student data",
      );
    }
    await assertCanWriteNow(admin, context, now);
    if (studentId) {
      await assertStudentInAdminUnit(admin, studentId, context);
    }
  }
}

// Return the student name for the audit snapshot.
async function assertStudentExists(
  studentId: string,
  requireActive = false,
): Promise<string> {
  const student = await prismaClient.student.findFirst({
    where: {
      id: studentId,
      deleted_at: requireActive ? null : undefined,
    },
    include: { person: { select: { full_name: true } } },
  });
  if (!student) {
    throw new ResponseError(404, "Student not found");
  }
  return student.person.full_name;
}

async function recordHealthDataAccess(
  admin: AdminUser,
  studentId: string,
  context: AuditRequestContext,
): Promise<void> {
  // Deduplicate repeated reads within the same viewing session.
  const { cached } = await withLookupCache(
    "health-record-access",
    [admin.id, studentId],
    async () => true,
  );
  if (cached) return;

  // Include the student name as the audit entity label.
  const student = await prismaClient.student.findUnique({
    where: { id: studentId },
    select: { person: { select: { full_name: true } } },
  });

  await AuditService.record({
    action: AuditAction.ACCESS_HEALTH_DATA,
    source: AuditSource.UI,
    entity_type: "Student",
    entity_id: studentId,
    admin_id: admin.id,
    new_values: { resource: "HealthRecord", full_name: student?.person.full_name ?? null },
    ip_address: context.ip_address,
    user_agent: context.user_agent,
  });
}

export class HealthRecordService {
  static async create(
    admin: AdminUser,
    request: CreateHealthRecordRequest,
    context: AuditRequestContext = {},
    now: Date = new Date(),
  ): Promise<HealthRecordResponse> {
    await assertWriteAllowed(admin, "create", context, now, request.student_id);
    await assertCanViewSensitiveData(admin, context);

    const createRequest = Validation.validate(
      HealthRecordValidation.CREATE,
      request,
    );

    const studentFullName = await assertStudentExists(
      createRequest.student_id,
      true,
    );

    let created;
    try {
      created = await prismaClient.$transaction(async (tx) => {
        const existing = await tx.healthRecord.findUnique({
          where: { student_id: createRequest.student_id },
        });
        if (existing?.deleted_at === null) {
          throw new ResponseError(400, DUPLICATE_HEALTH_RECORD_MESSAGE);
        }
        const newRecord = existing
          ? await tx.healthRecord.update({
              where: { id: existing.id },
              data: {
                blood_type: createRequest.blood_type ?? null,
                needs_assistance: createRequest.needs_assistance ?? false,
                height_cm: createRequest.height_cm ?? null,
                weight_kg: createRequest.weight_kg ?? null,
                deleted_at: null,
              },
            })
          : await tx.healthRecord.create({
              data: {
                student_id: createRequest.student_id,
                blood_type: createRequest.blood_type,
                needs_assistance: createRequest.needs_assistance ?? false,
                height_cm: createRequest.height_cm ?? null,
                weight_kg: createRequest.weight_kg ?? null,
              },
            });

        await AuditService.record(
          {
            action: existing ? AuditAction.UPDATE_HEALTH_RECORD : AuditAction.CREATE_HEALTH_RECORD,
            source: AuditSource.UI,
            entity_type: "HealthRecord",
            entity_id: newRecord.id,
            admin_id: admin.id,
            ...(existing ? { old_values: toHealthRecordAuditSnapshot(existing, studentFullName) } : {}),
            new_values: toHealthRecordAuditSnapshot(newRecord, studentFullName),
            ip_address: context.ip_address,
            user_agent: context.user_agent,
          },
          tx,
        );
        if (newRecord.height_cm !== null || newRecord.weight_kg !== null) {
          const measurement = await tx.healthMeasurement.create({ data: { student_id: newRecord.student_id, measured_at: new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`), height_cm: newRecord.height_cm, weight_kg: newRecord.weight_kg, bmi: bmiOf(newRecord.height_cm === null ? null : Number(newRecord.height_cm), newRecord.weight_kg === null ? null : Number(newRecord.weight_kg)), created_by_id: admin.id } });
          await AuditService.record({ action: AuditAction.CREATE_HEALTH_MEASUREMENT, source: AuditSource.UI, entity_type: "HealthMeasurement", entity_id: measurement.id, admin_id: admin.id, new_values: toHealthMeasurementAuditSnapshot(measurement, studentFullName), ip_address: context.ip_address, user_agent: context.user_agent }, tx);
        }

        return newRecord;
      });
    } catch (error) {
      rethrowAsFriendlyHealthRecordConflict(error);
    }

    return toHealthRecordResponse(created);
  }

  static async update(
    admin: AdminUser,
    request: UpdateHealthRecordRequest,
    context: AuditRequestContext = {},
    now: Date = new Date(),
  ): Promise<HealthRecordResponse> {
    await assertWriteAllowed(admin, "update", context, now, request.student_id);
    await assertCanViewSensitiveData(admin, context);

    const updateRequest = Validation.validate(
      HealthRecordValidation.UPDATE,
      request,
    );

    const studentFullName = await assertStudentExists(
      updateRequest.student_id,
      true,
    );

    const existing = await prismaClient.healthRecord.findFirst({
      where: { student_id: updateRequest.student_id },
    });
    if (!existing) {
      throw new ResponseError(404, "Health record not found");
    }
    if (existing.deleted_at !== null) {
      throw new ResponseError(
        400,
        "Cannot update a deleted health record. Restore it first.",
      );
    }

    const updated = await prismaClient.$transaction(async (tx) => {
      const updatedRecord = await tx.healthRecord.update({
        where: { id: existing.id },
        data: {
          blood_type: updateRequest.blood_type,
          needs_assistance: updateRequest.needs_assistance,
          height_cm: updateRequest.height_cm,
          weight_kg: updateRequest.weight_kg,
        },
      });

      await AuditService.record(
        {
          action: AuditAction.UPDATE_HEALTH_RECORD,
          source: AuditSource.UI,
          entity_type: "HealthRecord",
          entity_id: updatedRecord.id,
          admin_id: admin.id,
          old_values: toHealthRecordAuditSnapshot(existing, studentFullName),
          new_values: toHealthRecordAuditSnapshot(updatedRecord, studentFullName),
          ip_address: context.ip_address,
          user_agent: context.user_agent,
        },
        tx,
      );
      if ((updateRequest.height_cm !== undefined || updateRequest.weight_kg !== undefined) && (updatedRecord.height_cm !== null || updatedRecord.weight_kg !== null)) {
        const measurement = await tx.healthMeasurement.create({ data: { student_id: updatedRecord.student_id, measured_at: new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`), height_cm: updatedRecord.height_cm, weight_kg: updatedRecord.weight_kg, bmi: bmiOf(updatedRecord.height_cm === null ? null : Number(updatedRecord.height_cm), updatedRecord.weight_kg === null ? null : Number(updatedRecord.weight_kg)), created_by_id: admin.id } });
        await AuditService.record({ action: AuditAction.CREATE_HEALTH_MEASUREMENT, source: AuditSource.UI, entity_type: "HealthMeasurement", entity_id: measurement.id, admin_id: admin.id, new_values: toHealthMeasurementAuditSnapshot(measurement, studentFullName), ip_address: context.ip_address, user_agent: context.user_agent }, tx);
      }

      return updatedRecord;
    });

    return toHealthRecordResponse(updated);
  }

  static async remove(
    admin: AdminUser,
    request: DeleteHealthRecordRequest,
    context: AuditRequestContext = {},
  ): Promise<boolean> {
    if (admin.role !== AdminRole.SUPER_ADMIN) {
      await recordUnauthorizedHealthRecordAction(
        admin,
        "delete",
        context,
        request.student_id,
      );
      throw new ResponseError(
        403,
        "Forbidden: Only Super Admin can delete health data",
      );
    }

    const deleteRequest = Validation.validate(
      HealthRecordValidation.DELETE,
      request,
    );

    const existing = await prismaClient.healthRecord.findFirst({
      where: { student_id: deleteRequest.student_id },
    });
    if (!existing) {
      throw new ResponseError(404, "Health record not found");
    }
    if (existing.deleted_at !== null) {
      throw new ResponseError(400, "Health record is already deleted");
    }

    const studentFullName = await assertStudentExists(deleteRequest.student_id);

    const deletedAt = new Date();
    await prismaClient.$transaction(async (tx) => {
      await tx.healthRecord.update({
        where: { id: existing.id },
        data: { deleted_at: deletedAt },
      });

      await AuditService.record(
        {
          action: AuditAction.DELETE_HEALTH_RECORD,
          source: AuditSource.UI,
          entity_type: "HealthRecord",
          entity_id: existing.id,
          admin_id: admin.id,
          old_values: toHealthRecordAuditSnapshot(existing, studentFullName),
          new_values: { deleted_at: deletedAt.toISOString() },
          ip_address: context.ip_address,
          user_agent: context.user_agent,
        },
        tx,
      );
    });

    return true;
  }

  static async restore(
    admin: AdminUser,
    request: RestoreHealthRecordRequest,
    context: AuditRequestContext = {},
  ): Promise<HealthRecordResponse> {
    if (admin.role !== AdminRole.SUPER_ADMIN) {
      await recordUnauthorizedHealthRecordAction(
        admin,
        "restore",
        context,
        request.student_id,
      );
      throw new ResponseError(
        403,
        "Forbidden: Only Super Admin can restore health data",
      );
    }

    const restoreRequest = Validation.validate(
      HealthRecordValidation.RESTORE,
      request,
    );

    const existing = await prismaClient.healthRecord.findFirst({
      where: { student_id: restoreRequest.student_id },
    });
    if (!existing) {
      throw new ResponseError(404, "Health record not found");
    }
    if (existing.deleted_at === null) {
      throw new ResponseError(
        400,
        "Health record is not in the trash bin. It might be active or permanently deleted.",
      );
    }

    const restored = await prismaClient.$transaction(async (tx) => {
      const restoredRecord = await tx.healthRecord.update({
        where: { id: existing.id },
        data: { deleted_at: null },
      });

      await AuditService.record(
        {
          action: AuditAction.UPDATE_HEALTH_RECORD,
          source: AuditSource.UI,
          entity_type: "HealthRecord",
          entity_id: restoredRecord.id,
          admin_id: admin.id,
          old_values: {
            deleted_at: existing.deleted_at!.toISOString(),
          },
          new_values: { deleted_at: null },
          ip_address: context.ip_address,
          user_agent: context.user_agent,
        },
        tx,
      );

      return restoredRecord;
    });

    return toHealthRecordResponse(restored);
  }

  static async get(
    admin: AdminUser,
    request: GetHealthRecordRequest,
    context: AuditRequestContext = {},
  ): Promise<HealthRecordResponse> {
    await assertCanViewSensitiveData(admin, context);

    const getRequest = Validation.validate(HealthRecordValidation.GET, request);

    await assertCanViewStudentInScope(admin, getRequest.student_id);

    const record = await prismaClient.healthRecord.findFirst({
      where: { student_id: getRequest.student_id, deleted_at: null },
    });
    if (!record) {
      throw new ResponseError(404, "Health record not found");
    }

    await recordHealthDataAccess(admin, getRequest.student_id, context);

    return toHealthRecordResponse(record);
  }
}
