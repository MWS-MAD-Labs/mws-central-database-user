import type { HealthMeasurement } from "../generated/prisma/client";
import type { AuditValue } from "./audit-log-model";

export type CreateHealthMeasurementRequest = {
  student_id: string;
  measured_at: string;
  height_cm?: number | null;
  weight_kg?: number | null;
  corrects_measurement_id?: string;
};

export type HealthMeasurementResponse = {
  id: string;
  student_id: string;
  measured_at: string;
  height_cm: number | null;
  weight_kg: number | null;
  bmi: number | null;
  corrects_measurement_id: string | null;
  created_at: string;
};

export const toHealthMeasurementResponse = (
  measurement: HealthMeasurement,
): HealthMeasurementResponse => ({
  id: measurement.id,
  student_id: measurement.student_id,
  measured_at: measurement.measured_at.toISOString().slice(0, 10),
  height_cm: measurement.height_cm === null ? null : Number(measurement.height_cm),
  weight_kg: measurement.weight_kg === null ? null : Number(measurement.weight_kg),
  bmi: measurement.bmi === null ? null : Number(measurement.bmi),
  corrects_measurement_id: measurement.corrects_measurement_id,
  created_at: measurement.created_at.toISOString(),
});

export const toHealthMeasurementAuditSnapshot = (
  measurement: HealthMeasurement,
  studentFullName?: string,
): AuditValue => ({
  student_id: measurement.student_id,
  full_name: studentFullName ?? null,
  measured_at: measurement.measured_at.toISOString().slice(0, 10),
  height_cm: measurement.height_cm === null ? null : Number(measurement.height_cm),
  weight_kg: measurement.weight_kg === null ? null : Number(measurement.weight_kg),
  bmi: measurement.bmi === null ? null : Number(measurement.bmi),
  corrects_measurement_id: measurement.corrects_measurement_id,
});
