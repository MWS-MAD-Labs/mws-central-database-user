import { describe, afterEach, beforeEach, it, expect } from "bun:test";
import {
  TestRequest,
  AdminUserTest,
  MasterDataTest,
  StudentTest,
  ClassTest,
  GradeTest,
  EmployeeTest,
  InternTest,
  ApiClientTest,
  AuditLogTest,
} from "./test-utils";
import { StudentSupportRole } from "../generated/prisma/client";
import { logger } from "../lib/logger";
import { prismaClient } from "../lib/prisma";

const READ_SCOPE = "student_support_assignments:read";

function authHeader(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function createTeachingEmployee(email: string): Promise<{ id: string; person_id: string }> {
  const masterUnit = await prismaClient.masterUnit.findFirstOrThrow({
    where: { name: { startsWith: "TEST_" } },
  });
  const position = await prismaClient.masterJobPosition.findFirstOrThrow({
    where: { name: { startsWith: "TEST_" } },
  });
  const building = await prismaClient.masterBuilding.findFirstOrThrow({
    where: { name: { startsWith: "TEST_" } },
  });
  const teachingLevel = await prismaClient.masterJobLevel.create({
    data: {
      name: `TEST_LVL_TEACHER_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      is_teaching_role: true,
    },
  });
  const person = await EmployeeTest.create({
    email,
    unitId: masterUnit.id,
    jobPositionId: position.id,
    jobLevelId: teachingLevel.id,
    buildingId: building.id,
  });
  return person.employee!;
}

// A student is on the Special Education list with the flag, a profile and an active class.
async function makeSpecialNeeds(id: string, current_class_id?: string) {
  await prismaClient.student.update({ where: { id }, data: { sn: true, ...(current_class_id ? { current_class_id } : {}) } });
  await prismaClient.studentSpecialNeedsProfile.create({
    data: { student_id: id, needs: { create: { need_type: "OTHER", description: "Test Special Needs profile." } } },
  });
}

describe("Student Support Assignment API (internal)", () => {
  let studentId: string;
  let classId: string;

  // Delete students first because employee assignment FKs do not cascade.
  async function cleanup() {
    await AuditLogTest.delete();
    await ApiClientTest.delete();
    await StudentTest.delete();
    await InternTest.delete();
    await EmployeeTest.delete();
    await AdminUserTest.delete();
    // Delete grades before their units.
    await GradeTest.delete();
    await MasterDataTest.delete();
  }

  beforeEach(async () => {
    await cleanup();
    await MasterDataTest.create();

    const student = await StudentTest.create({
      email: "test_seapi_student@millennia21.id",
      nis: "9600001",
    });
    studentId = student.student!.id;
    // New SE assignments need a Special Needs student with a profile and an active class.
    const klass = await ClassTest.create({
      gradeId: student.student!.current_grade_id,
      academicYearId: student.student!.join_academic_year_id,
    });
    classId = klass.id;
    await makeSpecialNeeds(studentId, classId);
  });

  afterEach(async () => {
    await cleanup();
  });

  describe("GET /api/internal/student-support-assignments/caseload-limit", () => {
    it("tells an application the limit, and needs the read scope", async () => {
      const { token } = await ApiClientTest.createWithToken({ scopeNames: [READ_SCOPE] });
      const response = await TestRequest.get(
        "/api/internal/student-support-assignments/caseload-limit",
        undefined,
        authHeader(token),
      );
      expect(response.status).toBe(200);
      expect((await response.json()).data).toEqual({ max_students: 2 });

      const { token: noScope } = await ApiClientTest.createWithToken({ scopeNames: ["students:read"] });
      const denied = await TestRequest.get(
        "/api/internal/student-support-assignments/caseload-limit",
        undefined,
        authHeader(noScope),
      );
      expect(denied.status).toBe(403);
    });
  });

  describe("GET /api/internal/student-support-assignments", () => {
    it("should list active assignments with employee/student emails", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();
      const teacher = await createTeachingEmployee(
        "test_seapi_teacher_1@millennia21.id",
      );

      await TestRequest.post(
        `/api/admin/students/${studentId}/support-assignments`,
        { employee_id: teacher.id, role: StudentSupportRole.SPECIAL_ED },
        accessToken,
      );

      const { token } = await ApiClientTest.createWithToken({
        scopeNames: [READ_SCOPE],
      });

      const response = await TestRequest.get(
        "/api/internal/student-support-assignments",
        undefined,
        authHeader(token),
      );
      const body = await response.json();
      logger.debug(body);

      expect(response.status).toBe(200);
      expect(body.data.length).toBe(1);
      expect(body.data[0].employee_email).toBe(
        "test_seapi_teacher_1@millennia21.id",
      );
      expect(body.data[0].student_email).toBe(
        "test_seapi_student@millennia21.id",
      );
    expect(body.data[0].role).toBe(StudentSupportRole.SPECIAL_ED);
      expect(body.data[0].workforce_member.type).toBe("EMPLOYEE");
      expect(body.data[0].workforce_member.person_id).toBe(teacher.person_id);
    });

    it("leaves out the assignment of a student who is archived, no longer active or not on the Special Education list, and archiving ends it", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();
      const teacher = await createTeachingEmployee("test_seapi_teacher_archived@millennia21.id");
      const assignment = await prismaClient.studentSupportAssignment.create({
        data: { student_id: studentId, employee_id: teacher.id, role: StudentSupportRole.SPECIAL_ED },
      });
      const { token } = await ApiClientTest.createWithToken({ scopeNames: [READ_SCOPE] });
      const listed = async () => {
        const response = await TestRequest.get("/api/internal/student-support-assignments", undefined, authHeader(token));
        expect(response.status).toBe(200);
        return ((await response.json()).data as { employee_id: string | null }[]).filter((item) => item.employee_id === teacher.id).length;
      };
      expect(await listed()).toBe(1);

      // A student who left is not given to an application, even while the assignment is still open.
      await prismaClient.student.update({ where: { id: studentId }, data: { status: "WITHDRAWN" } });
      expect(await listed()).toBe(0);
      await prismaClient.student.update({ where: { id: studentId }, data: { status: "ACTIVE" } });

      // A legacy student with the flag but no profile is not on the Special Education list, so neither is the assignment, until the profile is written.
      await prismaClient.studentSpecialNeedsProfile.deleteMany({ where: { student_id: studentId } });
      expect(await listed()).toBe(0);
      await makeSpecialNeeds(studentId);
      expect(await listed()).toBe(1);

      const archived = await TestRequest.patch(`/api/admin/students/delete/${studentId}`, {}, accessToken);
      expect(archived.status).toBe(200);
      expect(await listed()).toBe(0);
      const ended = await prismaClient.studentSupportAssignment.findUniqueOrThrow({ where: { id: assignment.id } });
      expect(ended.end_date).not.toBeNull();
    });

    it("pages assignments that share created_at in a stable order", async () => {
      const teacher = await createTeachingEmployee("test_seapi_teacher_page@millennia21.id");
      // Inserted straight into the table, so the caseload limit does not apply here.
      const createdAt = new Date();
      const expected: string[] = [];
      for (let index = 0; index < 8; index += 1) {
        const student = await StudentTest.create({
          email: `test_seapi_page_${index}@millennia21.id`,
          nis: `96001${String(index).padStart(2, "0")}`,
        });
        expected.push(student.email);
        await makeSpecialNeeds(student.student!.id, classId);
        await prismaClient.studentSupportAssignment.create({
          data: {
            // Reverse id order, so only the id tie-breaker returns them sorted.
            id: `test_seapi_page_${7 - index}`,
            student_id: student.student!.id,
            employee_id: teacher.id,
            role: StudentSupportRole.SPECIAL_ED,
            created_at: createdAt,
          },
        });
      }
      const { token } = await ApiClientTest.createWithToken({ scopeNames: [READ_SCOPE] });

      const seen: string[] = [];
      for (let page = 1; ; page += 1) {
        const response = await TestRequest.get(
          `/api/internal/student-support-assignments?page=${page}&size=1`,
          undefined,
          authHeader(token),
        );
        const body = await response.json();
        expect(response.status).toBe(200);
        for (const item of body.data as { employee_id: string | null; student_email: string }[]) {
          if (item.employee_id === teacher.id) seen.push(item.student_email);
        }
        if (page >= body.paging.total_page) break;
      }

      expect(seen).toEqual([...expected].reverse());
    });

    it("should list an active intern assignment with a workforce discriminator", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();
      const masterUnit = await prismaClient.masterUnit.findFirstOrThrow({
        where: { name: { startsWith: "TEST_" } },
      });
      const building = await prismaClient.masterBuilding.findFirstOrThrow({
        where: { name: { startsWith: "TEST_" } },
      });
      const position = await prismaClient.masterJobPosition.upsert({
        where: { name: "Special Education Teacher" },
        update: { is_teaching_position: true },
        create: { name: "Special Education Teacher", is_teaching_position: true },
      });
      const intern = await InternTest.create({
        email: "test_intern_seapi@millennia21.id",
        unitId: masterUnit.id,
        jobPositionId: position.id,
        buildingId: building.id,
      });
      await prismaClient.intern.update({
        where: { id: intern.id },
        data: { end_date: new Date("2027-06-30") },
      });
      await TestRequest.post(
        `/api/admin/students/${studentId}/support-assignments`,
        { intern_id: intern.id, role: StudentSupportRole.SPECIAL_ED },
        accessToken,
      );
      const { token } = await ApiClientTest.createWithToken({
        scopeNames: [READ_SCOPE],
      });

      const response = await TestRequest.get(
        "/api/internal/student-support-assignments",
        undefined,
        authHeader(token),
      );
      const body = await response.json();
      const assignment = body.data.find(
        (item: { workforce_member: { id: string } }) =>
          item.workforce_member.id === intern.id,
      );

      expect(response.status).toBe(200);
      expect(assignment.workforce_member).toMatchObject({
        type: "INTERN",
        id: intern.id,
        person_id: intern.person_id,
        employee_id: null,
      });
      expect(assignment.employee_id).toBeNull();
      expect(assignment.employee_email).toBeNull();
    });

    it("should not include an assignment that has already ended", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();
      const teacher = await createTeachingEmployee(
        "test_seapi_teacher_2@millennia21.id",
      );

      const assignResponse = await TestRequest.post(
        `/api/admin/students/${studentId}/support-assignments`,
        { employee_id: teacher.id, role: StudentSupportRole.SPECIAL_ED },
        accessToken,
      );
      const assignBody = await assignResponse.json();

      await TestRequest.patch(
        `/api/admin/students/${studentId}/support-assignments/${assignBody.data.id}/end`,
        {},
        accessToken,
      );

      const { token } = await ApiClientTest.createWithToken({
        scopeNames: [READ_SCOPE],
      });

      const response = await TestRequest.get(
        "/api/internal/student-support-assignments",
        undefined,
        authHeader(token),
      );
      const body = await response.json();
      logger.debug(body);

      expect(response.status).toBe(200);
      expect(body.data.length).toBe(0);
    });

    it("should reject a client without the required scope", async () => {
      const { token } = await ApiClientTest.createWithToken({
        scopeNames: ["employees:read"],
      });

      const response = await TestRequest.get(
        "/api/internal/student-support-assignments",
        undefined,
        authHeader(token),
      );

      expect(response.status).toBe(403);
    });

    it("should reject an unauthenticated request", async () => {
      const response = await TestRequest.get(
        "/api/internal/student-support-assignments",
      );

      expect(response.status).toBe(401);
    });
  });
});
