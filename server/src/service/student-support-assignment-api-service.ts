import { ClassStatus, StudentStatus, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuditRequestContext } from "../model/audit-log-model";
import { paginate, type Pageable } from "../model/page-model";
import {
  toStudentSupportAssignmentResponse,
  type StudentSupportAssignmentListRequest,
  type StudentSupportAssignmentResponse,
  type StudentSupportAssignmentWithRelations,
} from "../model/student-support-assignment-api-model";
import type { ApiClientVariables } from "../type/hono-context";
import { StudentSupportAssignmentApiValidation } from "../validation/student-support-assignment-api-validation";
import { Validation } from "../validation/validation";

const ASSIGNMENT_INCLUDE = {
  employee: { include: { person: true } },
  intern: true,
  student: { include: { person: true } },
} as const;

export class StudentSupportAssignmentApiService {
  // Routine roster syncs rely on last_used_at instead of per-call audits.
  static async list(
    _client: ApiClientVariables,
    request: StudentSupportAssignmentListRequest,
    _context: AuditRequestContext = {},
  ): Promise<Pageable<StudentSupportAssignmentResponse>> {
    const listRequest = Validation.validate(
      StudentSupportAssignmentApiValidation.LIST,
      request,
    );

    // Only currently-active assignments - a consuming app wants "who is
    // this SE teacher supporting right now", not historical ones.
    const whereClause: Prisma.StudentSupportAssignmentWhereInput = {
      end_date: null,
      deleted_at: null,
      // The same students as the Special Education list: an archived, inactive or unprofiled student has no SE teacher to sync.
      student: {
        deleted_at: null,
        status: StudentStatus.ACTIVE,
        sn: true,
        special_needs_profile: { deleted_at: null },
        current_class_id: { not: null },
        current_class: { status: ClassStatus.ACTIVE },
      },
    };

    return paginate(listRequest.page, listRequest.size, {
      count: () =>
        prismaClient.studentSupportAssignment.count({ where: whereClause }),
      findMany: () =>
        prismaClient.studentSupportAssignment
          .findMany({
            where: whereClause,
            take: listRequest.size,
            skip: (listRequest.page - 1) * listRequest.size,
            // id breaks created_at ties so pages never overlap or skip rows.
            orderBy: [{ created_at: "desc" }, { id: "asc" }],
            include: ASSIGNMENT_INCLUDE,
          })
          .then((assignments) =>
            (assignments as StudentSupportAssignmentWithRelations[]).map(
              toStudentSupportAssignmentResponse,
            ),
          ),
    });
  }
}
