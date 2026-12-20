import { prismaClient } from "../lib/prisma";
import { paginate, type Pageable } from "../model/page-model";
import type { GradeSubjectListRequest, GradeSubjectResponseForApi } from "../model/grade-subject-api-model";
import { GradeSubjectApiValidation } from "../validation/grade-subject-api-validation";
import { Validation } from "../validation/validation";

export class GradeSubjectApiService {
  // Every subject of every grade, in a fixed order so the pages do not shift while an app reads them.
  static async list(request: GradeSubjectListRequest): Promise<Pageable<GradeSubjectResponseForApi>> {
    const listRequest = Validation.validate(GradeSubjectApiValidation.LIST, request);
    return paginate(listRequest.page, listRequest.size, {
      count: () => prismaClient.gradeSubject.count(),
      findMany: async () => {
        const rows = await prismaClient.gradeSubject.findMany({
          take: listRequest.size,
          skip: (listRequest.page - 1) * listRequest.size,
          orderBy: [{ grade: { level: "asc" } }, { subject: { name: "asc" } }, { id: "asc" }],
          select: { grade: { select: { id: true, name: true } }, subject: { select: { id: true, name: true, pillar: true, is_religion_subject: true, religion_coverage_mode: true, religion_codes: true } } },
        });
        return rows.map((row) => ({ grade_id: row.grade.id, grade_name: row.grade.name, subject_id: row.subject.id, subject_name: row.subject.name, subject_pillar: row.subject.pillar, subject_is_religion: row.subject.is_religion_subject, subject_religion_coverage_mode: row.subject.religion_coverage_mode, subject_religion_codes: row.subject.religion_codes }));
      },
    });
  }
}
