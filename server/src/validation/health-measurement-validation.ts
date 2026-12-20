import { z } from "zod";
import { LIMITS } from "../constants/limits";

const measure = (min: number, max: number, name: string) =>
  z.number({ message: `${name} must be a number` })
    .min(min, `${name} is at least ${min}`)
    .max(max, `${name} is at most ${max}`)
    .refine((value) => Math.round(value * 10) / 10 === value, `${name} can have one decimal`)
    .nullable()
    .optional();

export class HealthMeasurementValidation {
  static readonly CREATE = z.object({
    student_id: z.string().min(1, "Student ID is required"),
    measured_at: z.iso.date("Measured date must be a valid date"),
    height_cm: measure(LIMITS.HEIGHT_CM_MIN, LIMITS.HEIGHT_CM_MAX, "Height"),
    weight_kg: measure(LIMITS.WEIGHT_KG_MIN, LIMITS.WEIGHT_KG_MAX, "Weight"),
    corrects_measurement_id: z.string().min(1).optional(),
  }).strict().refine(
    (value) => typeof value.height_cm === "number" && typeof value.weight_kg === "number",
    "Height and weight are required",
  );

  static readonly LIST = z.object({
    student_id: z.string().min(1, "Student ID is required"),
  }).strict();
}
