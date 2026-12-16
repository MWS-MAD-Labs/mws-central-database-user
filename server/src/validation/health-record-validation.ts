import { z } from "zod";
import { LIMITS } from "../constants/limits";
import { BloodType } from "../generated/prisma/client";

const BLOOD_TYPE_VALUES = Object.keys(BloodType) as [
  keyof typeof BloodType,
  ...(keyof typeof BloodType)[],
];

// One decimal at most, within what a student can measure; null takes the measure away.
const measure = (min: number, max: number, name: string) =>
  z
    .number({ message: `${name} must be a number` })
    .min(min, `${name} is at least ${min}`)
    .max(max, `${name} is at most ${max}`)
    .refine((value) => Math.round(value * 10) / 10 === value, `${name} can have one decimal`)
    .nullable()
    .optional();

export class HealthRecordValidation {
  static readonly CREATE = z.object({
    student_id: z.string().min(1, "Student ID is required"),
    blood_type: z
      .enum(BLOOD_TYPE_VALUES, { message: "Blood type must be a valid format" })
      .optional(),
    needs_assistance: z.boolean().optional(),
    height_cm: measure(LIMITS.HEIGHT_CM_MIN, LIMITS.HEIGHT_CM_MAX, "Height"),
    weight_kg: measure(LIMITS.WEIGHT_KG_MIN, LIMITS.WEIGHT_KG_MAX, "Weight"),
  });

  static readonly UPDATE = z.object({
    student_id: z.string().min(1, "Student ID is required"),
    blood_type: z
      .enum(BLOOD_TYPE_VALUES, { message: "Blood type must be a valid format" })
      .optional(),
    needs_assistance: z.boolean().optional(),
    height_cm: measure(LIMITS.HEIGHT_CM_MIN, LIMITS.HEIGHT_CM_MAX, "Height"),
    weight_kg: measure(LIMITS.WEIGHT_KG_MIN, LIMITS.WEIGHT_KG_MAX, "Weight"),
  });

  static readonly DELETE = z.object({
    student_id: z.string().min(1, "Student ID is required"),
  });

  static readonly RESTORE = z.object({
    student_id: z.string().min(1, "Student ID is required"),
  });

  static readonly GET = z.object({
    student_id: z.string().min(1, "Student ID is required"),
  });
}
