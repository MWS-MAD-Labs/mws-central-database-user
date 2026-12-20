import type { Context } from "hono";
import type { AdminVariables } from "../../type/hono-context";
import type { CreateHealthMeasurementRequest } from "../../model/health-measurement-model";
import { HealthMeasurementService } from "../../service/health-measurement-service";
import { ResponseError } from "../../error/response-error";
import { getAuditRequestContext } from "../../utils/audit-request-context";

export class HealthMeasurementController {
  static async list(c: Context<{ Variables: AdminVariables }>) {
    const studentId = c.req.param("id");
    if (!studentId) throw new ResponseError(400, "Student ID is required in parameter");
    return c.json({ data: await HealthMeasurementService.list(c.var.admin, studentId, getAuditRequestContext(c)) });
  }

  static async create(c: Context<{ Variables: AdminVariables }>) {
    const studentId = c.req.param("id");
    if (!studentId) throw new ResponseError(400, "Student ID is required in parameter");
    const body = (await c.req.json()) as CreateHealthMeasurementRequest;
    return c.json({ data: await HealthMeasurementService.create(c.var.admin, { ...body, student_id: studentId }, getAuditRequestContext(c)) });
  }

  static async correct(c: Context<{ Variables: AdminVariables }>) {
    const studentId = c.req.param("id");
    const measurementId = c.req.param("measurementId");
    if (!studentId || !measurementId) throw new ResponseError(400, "Student and measurement IDs are required in parameters");
    const body = (await c.req.json()) as CreateHealthMeasurementRequest;
    return c.json({ data: await HealthMeasurementService.create(c.var.admin, { ...body, student_id: studentId, corrects_measurement_id: measurementId }, getAuditRequestContext(c)) });
  }
}
