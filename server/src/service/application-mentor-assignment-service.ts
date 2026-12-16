import { AdminRole, AuditAction, AuditSource, EmployeeStatus, Prisma, type AdminUser } from "../generated/prisma/client";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import type { AuditRequestContext } from "../model/audit-log-model";
import { AuditService } from "./audit-service";

const PERSON_SELECT = {
  id: true,
  full_name: true,
  email: true,
  employee: {
    select: {
      employee_id: true,
      status: true,
      deleted_at: true,
      unit: { select: { id: true, name: true } },
      job_position: { select: { name: true } },
    },
  },
} satisfies Prisma.PersonSelect;

type PersonRow = Prisma.PersonGetPayload<{ select: typeof PERSON_SELECT }>;

function assertSuperAdmin(admin: AdminUser) {
  if (admin.role !== AdminRole.SUPER_ADMIN) {
    throw new ResponseError(403, "Forbidden: Only Super Admin can manage mentor assignments");
  }
}

function isActiveStaff(person: PersonRow) {
  return Boolean(person.employee && !person.employee.deleted_at && person.employee.status === EmployeeStatus.ACTIVE);
}

function personView(person: PersonRow) {
  return {
    person_id: person.id,
    full_name: person.full_name,
    email: person.email,
    employee_id: person.employee?.employee_id ?? null,
    unit: person.employee?.unit ?? null,
    job_position: person.employee?.job_position?.name ?? null,
    employee_status: person.employee?.status ?? null,
    is_active: isActiveStaff(person),
  };
}

const ROW_SELECT = {
  id: true,
  application_id: true,
  started_at: true,
  ended_at: true,
  assigned_by_id: true,
  ended_by_id: true,
  mentee: { select: PERSON_SELECT },
  mentor: { select: PERSON_SELECT },
} satisfies Prisma.ApplicationMentorAssignmentSelect;

type AssignmentRow = Prisma.ApplicationMentorAssignmentGetPayload<{ select: typeof ROW_SELECT }>;

function assignmentView(row: AssignmentRow) {
  const mentee = personView(row.mentee);
  const mentor = personView(row.mentor);
  return {
    id: row.id,
    application_id: row.application_id,
    mentee,
    mentor,
    started_at: row.started_at,
    ended_at: row.ended_at,
    assigned_by_id: row.assigned_by_id,
    ended_by_id: row.ended_by_id,
    // Open rows whose people left stay stored but do not grant anything.
    effective: !row.ended_at && mentee.is_active && mentor.is_active,
  };
}

async function requireStaff(personId: string, label: string) {
  const person = await prismaClient.person.findUnique({ where: { id: personId }, select: PERSON_SELECT });
  if (!person || !person.employee) throw new ResponseError(404, `${label} is not a staff member`);
  if (!isActiveStaff(person)) throw new ResponseError(400, `${label} is not an active staff member`);
  return person;
}

function rethrowConcurrent(error: unknown): never {
  if ((error as { code?: string } | null)?.code === "P2002") {
    throw new ResponseError(409, "Mentor assignments changed at the same time. Refresh and try again.");
  }
  throw error;
}

// Mentors can have mentors, but the chain may never loop back
// (A mentors B mentors A, or A -> B -> C -> A).
async function assertNoLoop(
  tx: Prisma.TransactionClient,
  applicationId: string,
  mentorId: string,
  menteeIds: string[],
) {
  if (!menteeIds.length) return;
  const blocked = new Set(menteeIds);
  const seen = new Set<string>();
  let current: string | null = mentorId;
  while (current && !seen.has(current)) {
    if (blocked.has(current)) {
      throw new ResponseError(400, "This would create a mentoring loop: the selected staff is already above this mentor in the mentoring chain");
    }
    seen.add(current);
    const above: { mentor_person_id: string } | null = await tx.applicationMentorAssignment.findFirst({
      where: { application_id: applicationId, mentee_person_id: current, ended_at: null },
      select: { mentor_person_id: true },
    });
    current = above?.mentor_person_id ?? null;
  }
}

export class ApplicationMentorAssignmentService {
  static async list(admin: AdminUser, applicationId: string) {
    assertSuperAdmin(admin);
    const rows = await prismaClient.applicationMentorAssignment.findMany({
      where: { application_id: applicationId, ended_at: null },
      select: ROW_SELECT,
      orderBy: [{ mentee: { full_name: "asc" } }, { id: "asc" }],
    });
    return { application_id: applicationId, assignments: rows.map(assignmentView) };
  }

  static async history(admin: AdminUser, applicationId: string, menteePersonId?: string) {
    assertSuperAdmin(admin);
    const rows = await prismaClient.applicationMentorAssignment.findMany({
      where: { application_id: applicationId, ...(menteePersonId ? { mentee_person_id: menteePersonId } : {}) },
      select: ROW_SELECT,
      orderBy: [{ started_at: "desc" }, { id: "desc" }],
      take: 500,
    });
    return rows.map(assignmentView);
  }

  // Sets the mentor of a mentee. An existing open assignment is closed first.
  static async assign(
    admin: AdminUser,
    applicationId: string,
    request: { mentee_person_id: string; mentor_person_id: string },
    auditContext?: AuditRequestContext,
  ) {
    assertSuperAdmin(admin);
    const menteeId = String(request?.mentee_person_id ?? "").trim();
    const mentorId = String(request?.mentor_person_id ?? "").trim();
    if (!menteeId || !mentorId) throw new ResponseError(400, "mentee_person_id and mentor_person_id are required");
    if (menteeId === mentorId) throw new ResponseError(400, "A staff member cannot mentor themselves");
    await requireStaff(menteeId, "Mentee");
    await requireStaff(mentorId, "Mentor");

    const now = new Date();
    const created = await prismaClient.$transaction(async (tx) => {
      const previous = await tx.applicationMentorAssignment.findFirst({
        where: { application_id: applicationId, mentee_person_id: menteeId, ended_at: null },
      });
      await assertNoLoop(tx, applicationId, mentorId, [menteeId]);
      if (previous?.mentor_person_id === mentorId) {
        throw new ResponseError(409, "This mentor is already assigned to this staff member");
      }
      if (previous) {
        await tx.applicationMentorAssignment.update({
          where: { id: previous.id },
          data: { ended_at: now, ended_by_id: admin.id },
        });
      }
      const row = await tx.applicationMentorAssignment.create({
        data: {
          application_id: applicationId,
          mentee_person_id: menteeId,
          mentor_person_id: mentorId,
          started_at: now,
          assigned_by_id: admin.id,
        },
        select: ROW_SELECT,
      });
      await AuditService.record(
        {
          action: AuditAction.APPLICATION_MENTOR_ASSIGN,
          source: AuditSource.UI,
          entity_type: "ApplicationMentorAssignment",
          entity_id: row.id,
          admin_id: admin.id,
          old_values: previous
            ? { application_id: applicationId, mentee_person_id: menteeId, mentor_person_id: previous.mentor_person_id, assignment_id: previous.id }
            : undefined,
          new_values: { application_id: applicationId, mentee_person_id: menteeId, mentor_person_id: mentorId },
          ip_address: auditContext?.ip_address,
          user_agent: auditContext?.user_agent,
        },
        tx,
      );
      return row;
    }).catch(rethrowConcurrent);
    return assignmentView(created);
  }

  // Sets the full mentee list of one mentor. Removed mentees get their row closed;
  // added mentees move over from any previous mentor (that row is closed, not deleted).
  static async setMentees(
    admin: AdminUser,
    applicationId: string,
    mentorPersonId: string,
    request: { mentee_person_ids: string[] },
    auditContext?: AuditRequestContext,
  ) {
    assertSuperAdmin(admin);
    if (!Array.isArray(request?.mentee_person_ids)) throw new ResponseError(400, "mentee_person_ids must be an array");
    const wanted = [...new Set(request.mentee_person_ids.map((id) => String(id).trim()).filter(Boolean))];
    if (wanted.includes(mentorPersonId)) throw new ResponseError(400, "A staff member cannot mentor themselves");

    const current = await prismaClient.applicationMentorAssignment.findMany({
      where: { application_id: applicationId, mentor_person_id: mentorPersonId, ended_at: null },
      select: { id: true, mentee_person_id: true },
    });
    const currentIds = new Set(current.map((row) => row.mentee_person_id));
    const toAdd = wanted.filter((id) => !currentIds.has(id));
    const toEnd = current.filter((row) => !wanted.includes(row.mentee_person_id));
    if (toAdd.length) await requireStaff(mentorPersonId, "Mentor");
    for (const id of toAdd) await requireStaff(id, "Mentee");

    const now = new Date();
    await prismaClient.$transaction(async (tx) => {
      await assertNoLoop(tx, applicationId, mentorPersonId, toAdd);
      for (const row of toEnd) {
        await tx.applicationMentorAssignment.update({ where: { id: row.id }, data: { ended_at: now, ended_by_id: admin.id } });
        await AuditService.record(
          {
            action: AuditAction.APPLICATION_MENTOR_END,
            source: AuditSource.UI,
            entity_type: "ApplicationMentorAssignment",
            entity_id: row.id,
            admin_id: admin.id,
            old_values: { application_id: applicationId, mentee_person_id: row.mentee_person_id, mentor_person_id: mentorPersonId, ended_at: null },
            new_values: { application_id: applicationId, mentee_person_id: row.mentee_person_id, mentor_person_id: mentorPersonId, ended_at: now.toISOString() },
            ip_address: auditContext?.ip_address,
            user_agent: auditContext?.user_agent,
          },
          tx,
        );
      }
      for (const menteeId of toAdd) {
        const previous = await tx.applicationMentorAssignment.findFirst({
          where: { application_id: applicationId, mentee_person_id: menteeId, ended_at: null },
        });
        if (previous) {
          await tx.applicationMentorAssignment.update({ where: { id: previous.id }, data: { ended_at: now, ended_by_id: admin.id } });
        }
        const row = await tx.applicationMentorAssignment.create({
          data: { application_id: applicationId, mentee_person_id: menteeId, mentor_person_id: mentorPersonId, started_at: now, assigned_by_id: admin.id },
        });
        await AuditService.record(
          {
            action: AuditAction.APPLICATION_MENTOR_ASSIGN,
            source: AuditSource.UI,
            entity_type: "ApplicationMentorAssignment",
            entity_id: row.id,
            admin_id: admin.id,
            old_values: previous
              ? { application_id: applicationId, mentee_person_id: menteeId, mentor_person_id: previous.mentor_person_id, assignment_id: previous.id }
              : undefined,
            new_values: { application_id: applicationId, mentee_person_id: menteeId, mentor_person_id: mentorPersonId },
            ip_address: auditContext?.ip_address,
            user_agent: auditContext?.user_agent,
          },
          tx,
        );
      }
    }).catch(rethrowConcurrent);
    return { mentor_person_id: mentorPersonId, added: toAdd.length, removed: toEnd.length };
  }

  static async end(admin: AdminUser, applicationId: string, assignmentId: string, auditContext?: AuditRequestContext) {
    assertSuperAdmin(admin);
    const row = await prismaClient.applicationMentorAssignment.findFirst({
      where: { id: assignmentId, application_id: applicationId },
    });
    if (!row) throw new ResponseError(404, "Mentor assignment not found");
    if (row.ended_at) throw new ResponseError(409, "Mentor assignment has already ended");
    const ended = await prismaClient.$transaction(async (tx) => {
      const updated = await tx.applicationMentorAssignment.update({
        where: { id: row.id },
        data: { ended_at: new Date(), ended_by_id: admin.id },
        select: ROW_SELECT,
      });
      await AuditService.record(
        {
          action: AuditAction.APPLICATION_MENTOR_END,
          source: AuditSource.UI,
          entity_type: "ApplicationMentorAssignment",
          entity_id: row.id,
          admin_id: admin.id,
          old_values: { application_id: applicationId, mentee_person_id: row.mentee_person_id, mentor_person_id: row.mentor_person_id, ended_at: null },
          new_values: { application_id: applicationId, mentee_person_id: row.mentee_person_id, mentor_person_id: row.mentor_person_id, ended_at: updated.ended_at?.toISOString() ?? null },
          ip_address: auditContext?.ip_address,
          user_agent: auditContext?.user_agent,
        },
        tx,
      );
      return updated;
    });
    return assignmentView(ended);
  }

  // Internal read: only effective pairs, so apps never grant access through a staff member who left.
  static async listEffective(applicationId: string, filter: { mentor_person_id?: string; mentee_person_id?: string } = {}) {
    const rows = await prismaClient.applicationMentorAssignment.findMany({
      where: {
        application_id: applicationId,
        ended_at: null,
        ...(filter.mentor_person_id ? { mentor_person_id: filter.mentor_person_id } : {}),
        ...(filter.mentee_person_id ? { mentee_person_id: filter.mentee_person_id } : {}),
      },
      select: ROW_SELECT,
      orderBy: [{ mentee: { full_name: "asc" } }, { id: "asc" }],
    });
    return rows
      .map(assignmentView)
      .filter((row) => row.effective)
      .map((row) => ({
        id: row.id,
        mentee: { person_id: row.mentee.person_id, full_name: row.mentee.full_name, email: row.mentee.email, employee_id: row.mentee.employee_id, unit: row.mentee.unit },
        mentor: { person_id: row.mentor.person_id, full_name: row.mentor.full_name, email: row.mentor.email, employee_id: row.mentor.employee_id, unit: row.mentor.unit },
        started_at: row.started_at,
      }));
  }
}
