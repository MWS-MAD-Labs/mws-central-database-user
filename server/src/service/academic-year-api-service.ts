import { prismaClient } from "../lib/prisma";
import type { AcademicYearWithSemestersResponse } from "../model/academic-semester-model";

const date = (value: Date) => value.toISOString().slice(0, 10);

export class AcademicYearApiService {
  // Return the full academic-year history so consuming applications can report
  // activities from completed years as well as the current year.
  static async listActive(): Promise<AcademicYearWithSemestersResponse[]> {
    const years = await prismaClient.academicYear.findMany({
      include: { semesters: { orderBy: { position: "asc" } } },
      orderBy: { start_date: "desc" },
    });
    return years.map((year) => ({
      academic_year_id: year.id,
      academic_year: year.name,
      status: year.status,
      start_date: date(year.start_date),
      end_date: year.end_date ? date(year.end_date) : null,
      semesters: year.semesters.map((semester) => ({
        semester_id: semester.id,
        name: semester.name,
        position: semester.position,
        start_date: date(semester.start_date),
        end_date: date(semester.end_date),
        half_end_date: date(semester.half_end_date),
      })),
    }));
  }
}
