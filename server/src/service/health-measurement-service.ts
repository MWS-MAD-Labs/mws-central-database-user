import { AdminRole, AuditAction, AuditSource, type AdminUser } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { ResponseError } from "../error/response-error";
import type { AuditRequestContext } from "../model/audit-log-model";
import type { CreateHealthMeasurementRequest, HealthMeasurementResponse } from "../model/health-measurement-model";
import { toHealthMeasurementAuditSnapshot, toHealthMeasurementResponse } from "../model/health-measurement-model";
import { AuditService } from "./audit-service";
import { assertCanWriteNow } from "../utils/office-hours";
import { assertCanViewSensitiveData, assertCanViewStudentInScope, assertStudentInAdminUnit } from "../utils/sensitive-data";
import { HealthMeasurementValidation } from "../validation/health-measurement-validation";
import { Validation } from "../validation/validation";

const bmiOf = (height: number | null, weight: number | null) => {
  if (!height || !weight) return null;
  return Math.round((weight / (height / 100) ** 2) * 10) / 10;
};

async function assertWriteAllowed(admin: AdminUser, studentId: string, context: AuditRequestContext) {
  if (admin.role === AdminRole.VIEWER) throw new ResponseError(403, "Forbidden: Viewer cannot modify data");
  if (admin.role === AdminRole.DATABASE_ADMIN) {
    if (!admin.can_write_student_data) throw new ResponseError(403, "Forbidden: You don't have permission to write student data");
    await assertCanWriteNow(admin, context);
    await assertStudentInAdminUnit(admin, studentId, context);
  }
}

export class HealthMeasurementService {
  static async list(admin: AdminUser, studentId: string, context: AuditRequestContext = {}): Promise<HealthMeasurementResponse[]> {
    await assertCanViewSensitiveData(admin, context);
    const studentName = await assertCanViewStudentInScope(admin, studentId);
    const rows = await prismaClient.healthMeasurement.findMany({ where: { student_id: studentId }, orderBy: [{ measured_at: "desc" }, { created_at: "desc" }] });
    await AuditService.record({ action: AuditAction.ACCESS_HEALTH_DATA, source: AuditSource.UI, entity_type: "Student", entity_id: studentId, admin_id: admin.id, new_values: { resource: "HealthMeasurement", full_name: studentName, count: rows.length }, ip_address: context.ip_address, user_agent: context.user_agent });
    return rows.map(toHealthMeasurementResponse);
  }

  static async create(admin: AdminUser, request: CreateHealthMeasurementRequest, context: AuditRequestContext = {}): Promise<HealthMeasurementResponse> {
    const input = Validation.validate(HealthMeasurementValidation.CREATE, request);
    await assertWriteAllowed(admin, input.student_id, context);
    await assertCanViewSensitiveData(admin, context);
    const student = await prismaClient.student.findFirst({ where: { id: input.student_id, deleted_at: null }, include: { person: { select: { full_name: true } } } });
    if (!student) throw new ResponseError(404, "Student not found");
    if (input.corrects_measurement_id) {
      const original = await prismaClient.healthMeasurement.findFirst({ where: { id: input.corrects_measurement_id, student_id: input.student_id } });
      if (!original) throw new ResponseError(404, "Measurement to correct was not found");
    }
    const height = input.height_cm ?? null;
    const weight = input.weight_kg ?? null;
    const bmi = bmiOf(height, weight);
    const measurement = await prismaClient.$transaction(async (tx) => {
      const row = await tx.healthMeasurement.create({ data: { student_id: input.student_id, measured_at: new Date(`${input.measured_at}T00:00:00.000Z`), height_cm: height, weight_kg: weight, bmi, corrects_measurement_id: input.corrects_measurement_id, created_by_id: admin.id } });
      const current = await tx.healthRecord.findUnique({ where: { student_id: input.student_id } });
      const next = { ...(height !== null ? { height_cm: height } : {}), ...(weight !== null ? { weight_kg: weight } : {}) };
      if (current && Object.keys(next).length > 0) await tx.healthRecord.update({ where: { id: current.id }, data: { ...next, deleted_at: null } });
      else if (!current) await tx.healthRecord.create({ data: { student_id: input.student_id, ...next } });
      await AuditService.record({ action: AuditAction.CREATE_HEALTH_MEASUREMENT, source: AuditSource.UI, entity_type: "HealthMeasurement", entity_id: row.id, admin_id: admin.id, new_values: toHealthMeasurementAuditSnapshot(row, student.person.full_name), ip_address: context.ip_address, user_agent: context.user_agent }, tx);
      return row;
    });
    return toHealthMeasurementResponse(measurement);
  }
}
