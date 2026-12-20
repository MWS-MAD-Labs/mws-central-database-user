import { describe, afterEach, beforeEach, it, expect, spyOn } from "bun:test";
import {
  TestRequest,
  AdminUserTest,
  StudentTest,
  HealthNoteTest,
  MasterDataTest,
  AuditLogTest,
} from "./test-utils";
import { AuditAction, HealthNoteCategory } from "../generated/prisma/client";
import { logger } from "../lib/logger";
import { prismaClient } from "../lib/prisma";
import { AuditService } from "../service/audit-service";
import { createStudentRelationAdmin } from "./relation-scope-test-utils";
import { LIMITS } from "../constants/limits";

describe("Health Note", () => {
  let studentId: string;

  async function cleanup() {
    await AuditLogTest.delete();
    await HealthNoteTest.delete();
    await StudentTest.delete();
    await AdminUserTest.delete();
    await MasterDataTest.delete();
  }

  beforeEach(async () => {
    await cleanup();
    await MasterDataTest.create();

    const student = await StudentTest.create({
      email: "test_health_note@millennia21.id",
      nis: "9300002",
    });
    studentId = student.student!.id;
  });

  afterEach(async () => {
    await cleanup();
  });

  describe("POST /api/admin/students/:id/health-notes", () => {
    it("takes a dietary habits note, listed apart from the health info ones", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();
      const base = `/api/admin/students/${studentId}/health-notes`;
      await TestRequest.post(base, { category: "HEALTH_INFO", description: "Wears glasses" }, accessToken);
      const created = await TestRequest.post(base, { category: "DIETARY_HABITS", description: "Brings snacks only" }, accessToken);
      expect(created.status).toBe(200);
      expect((await created.json()).data.category).toBe("DIETARY_HABITS");

      const diet = await (await TestRequest.get(`${base}?category=DIETARY_HABITS`, accessToken)).json();
      expect(diet.data.map((note: { description: string }) => note.description)).toEqual(["Brings snacks only"]);
      const info = await (await TestRequest.get(`${base}?category=HEALTH_INFO`, accessToken)).json();
      expect(info.data.map((note: { description: string }) => note.description)).toEqual(["Wears glasses"]);
    });

    it("should create a health note as SUPER_ADMIN", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();

      const response = await TestRequest.post(
        `/api/admin/students/${studentId}/health-notes`,
        { category: "HEALTH_INFO", description: "Needs extra health monitoring" },
        accessToken,
      );
      const body = await response.json();
      logger.debug(body);

      expect(response.status).toBe(200);
      expect(body.data.category).toBe("HEALTH_INFO");
      expect(body.data.status).toBe("ACTIVE");

      const admin = await prismaClient.adminUser.findUniqueOrThrow({
        where: { email: "test_superadmin@millennia21.id" },
      });
      const auditLog = await prismaClient.auditLog.findFirstOrThrow({
        where: { action: AuditAction.CREATE_HEALTH_NOTE, admin_id: admin.id },
      });
      expect(auditLog.entity_type).toBe("HealthNote");
    });

    it("limits active notes per category", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();

      for (let index = 0; index < LIMITS.HEALTH_NOTES_PER_CATEGORY_MAX; index += 1) {
        const response = await TestRequest.post(
          `/api/admin/students/${studentId}/health-notes`,
          { category: "HEALTH_INFO", description: `Health note ${index}` },
          accessToken,
        );
        expect(response.status).toBe(200);
      }

      const refused = await TestRequest.post(
        `/api/admin/students/${studentId}/health-notes`,
        { category: "HEALTH_INFO", description: "One too many" },
        accessToken,
      );

      expect(refused.status).toBe(409);
      expect((await refused.json()).errors).toContain(`${LIMITS.HEALTH_NOTES_PER_CATEGORY_MAX}`);
    });

    it("rejects Special Needs notes from the admin Health endpoint", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();
      const response = await TestRequest.post(
        `/api/admin/students/${studentId}/health-notes`,
        { category: "SPECIAL_NEEDS", description: "Use the profile instead" },
        accessToken,
      );

      expect(response.status).toBe(400);
      expect((await response.json()).errors).toContain("Special Needs Profile");
    });

    it("should roll back health note creation entirely if the audit log write fails", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();

      const auditSpy = spyOn(AuditService, "record").mockRejectedValue(
        new Error("Simulated audit failure"),
      );

      try {
        const response = await TestRequest.post(
          `/api/admin/students/${studentId}/health-notes`,
          { category: "HEALTH_INFO", description: "Rollback test note" },
          accessToken,
        );

        expect(response.status).toBe(500);

        const note = await prismaClient.healthNote.findFirst({
          where: { student_id: studentId, description: "Rollback test note" },
        });
        expect(note).toBeNull();
      } finally {
        auditSpy.mockRestore();
      }
    });

    it("should reject (403) for VIEWER", async () => {
      const { accessToken } = await AdminUserTest.createViewer();

      const response = await TestRequest.post(
        `/api/admin/students/${studentId}/health-notes`,
        { category: "HEALTH_INFO", description: "Allergic to peanuts" },
        accessToken,
      );

      expect(response.status).toBe(403);

      const auditLog = await prismaClient.auditLog.findFirstOrThrow({
        where: { action: AuditAction.UNAUTHORIZED_ACCESS },
      });
      expect(auditLog.new_values).toMatchObject({
        reason: "blocked health note create",
        student_id: studentId,
      });
    });

    it("should reject (403) for DATABASE_ADMIN when the student is outside their unit", async () => {
      const juniorHighUnit = await prismaClient.masterUnit.findUniqueOrThrow({
        where: { name: "Junior High" },
      });
      const { accessToken } =
        await AdminUserTest.createDatabaseAdmin(juniorHighUnit.id);

      const response = await TestRequest.post(
        `/api/admin/students/${studentId}/health-notes`,
        { category: "HEALTH_INFO", description: "Allergic to peanuts" },
        accessToken,
      );
      const body = await response.json();
      logger.debug(body);

      expect(response.status).toBe(403);
      expect(body.errors).toContain("unit scope");
    });

    for (const scope of ["own", "selected", "all"] as const) {
      it(`should allow a DATABASE_ADMIN with ${scope} student-unit scope`, async () => {
        const { accessToken } = await createStudentRelationAdmin(
          studentId,
          scope,
          { canViewSensitiveData: true },
        );
        const response = await TestRequest.post(
          `/api/admin/students/${studentId}/health-notes`,
          { category: "HEALTH_INFO", description: `${scope} scope note` },
          accessToken,
        );

        expect(response.status).toBe(200);
      });
    }

    it("should reject (404) for a nonexistent student", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();

      const response = await TestRequest.post(
        `/api/admin/students/nonexistent-id/health-notes`,
        { category: "HEALTH_INFO", description: "Allergic to peanuts" },
        accessToken,
      );

      expect(response.status).toBe(404);
    });

    it("should allow multiple notes of the same category for a student", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();

      await TestRequest.post(
        `/api/admin/students/${studentId}/health-notes`,
        { category: "HEALTH_INFO", description: "First note" },
        accessToken,
      );
      const response = await TestRequest.post(
        `/api/admin/students/${studentId}/health-notes`,
        { category: "HEALTH_INFO", description: "Second note" },
        accessToken,
      );

      expect(response.status).toBe(200);
    });
  });

  describe("GET /api/admin/students/:id/health-notes", () => {
    it("should list health notes and write one ACCESS_HEALTH_DATA audit log per call", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();

      await HealthNoteTest.create({
        studentId,
        category: HealthNoteCategory.HEALTH_INFO,
        description: "Active note",
      });
      await HealthNoteTest.create({
        studentId,
        category: HealthNoteCategory.SPECIAL_NEEDS,
        description: "Deleted note",
        deletedAt: new Date(),
      });

      const activeResponse = await TestRequest.get(
        `/api/admin/students/${studentId}/health-notes`,
        accessToken,
      );
      const activeBody = await activeResponse.json();
      logger.debug(activeBody);

      expect(activeResponse.status).toBe(200);
      expect(activeBody.data.length).toBe(1);
      expect(activeBody.data[0].description).toBe("Active note");

      const deletedResponse = await TestRequest.get(
        `/api/admin/students/${studentId}/health-notes?is_deleted=true`,
        accessToken,
      );
      const deletedBody = await deletedResponse.json();

      expect(deletedBody.data.length).toBe(1);
      expect(deletedBody.data[0].description).toBe("Deleted note");

      const admin = await prismaClient.adminUser.findUniqueOrThrow({
        where: { email: "test_superadmin@millennia21.id" },
      });
      const auditLogs = await prismaClient.auditLog.findMany({
        where: { action: AuditAction.ACCESS_HEALTH_DATA, admin_id: admin.id },
      });
      expect(auditLogs.length).toBe(2);
      expect(auditLogs[0]!.entity_type).toBe("Student");
      expect(auditLogs[0]!.entity_id).toBe(studentId);
    });

    it("filters health information from legacy Special Needs notes", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();
      await HealthNoteTest.create({ studentId, category: HealthNoteCategory.HEALTH_INFO, description: "Health information" });
      await HealthNoteTest.create({ studentId, category: HealthNoteCategory.SPECIAL_NEEDS, description: "Legacy Special Needs note" });

      const response = await TestRequest.get(
        `/api/admin/students/${studentId}/health-notes?category=HEALTH_INFO`,
        accessToken,
      );
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.data.map((note: { description: string }) => note.description)).toEqual(["Health information"]);
    });

    it("should reject (404) for a nonexistent student", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();

      const response = await TestRequest.get(
        `/api/admin/students/nonexistent-id/health-notes`,
        accessToken,
      );

      expect(response.status).toBe(404);
    });

    it("should reject (403) a VIEWER without can_view_sensitive_data", async () => {
      const { accessToken } = await AdminUserTest.createViewer();

      const response = await TestRequest.get(
        `/api/admin/students/${studentId}/health-notes`,
        accessToken,
      );

      expect(response.status).toBe(403);
    });

    it("should allow a VIEWER granted can_view_sensitive_data to read", async () => {
      const { accessToken } = await AdminUserTest.createViewer(undefined, {
        canViewSensitiveData: true,
      });

      const response = await TestRequest.get(
        `/api/admin/students/${studentId}/health-notes`,
        accessToken,
      );

      expect(response.status).toBe(200);
    });
  });

  describe("PATCH /api/admin/students/:id/health-notes/:noteId", () => {
    it("should update a health note's status", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();
      const note = await HealthNoteTest.create({ studentId });

      const response = await TestRequest.patch(
        `/api/admin/students/${studentId}/health-notes/${note.id}`,
        { status: "RESOLVED", resolved_date: new Date().toISOString() },
        accessToken,
      );
      const body = await response.json();
      logger.debug(body);

      expect(response.status).toBe(200);
      expect(body.data.status).toBe("RESOLVED");
    });

    it("should reject (403) for VIEWER", async () => {
      const { accessToken } = await AdminUserTest.createViewer();
      const note = await HealthNoteTest.create({ studentId });

      const response = await TestRequest.patch(
        `/api/admin/students/${studentId}/health-notes/${note.id}`,
        { status: "RESOLVED" },
        accessToken,
      );

      expect(response.status).toBe(403);
    });

    it("should reject (404) for a nonexistent health note", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();

      const response = await TestRequest.patch(
        `/api/admin/students/${studentId}/health-notes/nonexistent-id`,
        { status: "RESOLVED" },
        accessToken,
      );

      expect(response.status).toBe(404);
    });

    it("should reject (400) updating a soft-deleted health note", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();
      const note = await HealthNoteTest.create({
        studentId,
        deletedAt: new Date(),
      });

      const response = await TestRequest.patch(
        `/api/admin/students/${studentId}/health-notes/${note.id}`,
        { status: "RESOLVED" },
        accessToken,
      );

      expect(response.status).toBe(400);
    });

    it("rejects editing a legacy Special Needs note through Health", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();
      const note = await HealthNoteTest.create({ studentId, category: HealthNoteCategory.SPECIAL_NEEDS });

      const response = await TestRequest.patch(
        `/api/admin/students/${studentId}/health-notes/${note.id}`,
        { description: "Use the profile instead" },
        accessToken,
      );

      expect(response.status).toBe(400);
      expect((await response.json()).errors).toContain("Special Needs Profile");
    });
  });

  describe("PATCH /api/admin/students/:id/health-notes/delete/:noteId", () => {
    it("should soft-delete a health note as SUPER_ADMIN", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();
      const note = await HealthNoteTest.create({ studentId });

      const response = await TestRequest.patch(
        `/api/admin/students/${studentId}/health-notes/delete/${note.id}`,
        {},
        accessToken,
      );

      expect(response.status).toBe(200);

      const deleted = await prismaClient.healthNote.findUniqueOrThrow({
        where: { id: note.id },
      });
      expect(deleted.deleted_at).not.toBeNull();
    });

    it("should reject (403) for DATABASE_ADMIN", async () => {
      const { accessToken } = await AdminUserTest.createDatabaseAdmin();
      const note = await HealthNoteTest.create({ studentId });

      const response = await TestRequest.patch(
        `/api/admin/students/${studentId}/health-notes/delete/${note.id}`,
        {},
        accessToken,
      );

      expect(response.status).toBe(403);
    });

    it("should reject (400) deleting an already-deleted health note", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();
      const note = await HealthNoteTest.create({
        studentId,
        deletedAt: new Date(),
      });

      const response = await TestRequest.patch(
        `/api/admin/students/${studentId}/health-notes/delete/${note.id}`,
        {},
        accessToken,
      );

      expect(response.status).toBe(400);
    });
  });

  describe("PATCH /api/admin/students/:id/health-notes/restore/:noteId", () => {
    it("should restore a soft-deleted health note as SUPER_ADMIN", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();
      const note = await HealthNoteTest.create({
        studentId,
        deletedAt: new Date(),
      });

      const response = await TestRequest.patch(
        `/api/admin/students/${studentId}/health-notes/restore/${note.id}`,
        {},
        accessToken,
      );
      const body = await response.json();
      logger.debug(body);

      expect(response.status).toBe(200);
      expect(body.data.id).toBe(note.id);

      const restored = await prismaClient.healthNote.findUniqueOrThrow({
        where: { id: note.id },
      });
      expect(restored.deleted_at).toBeNull();
    });

    it("should reject (403) for DATABASE_ADMIN", async () => {
      const { accessToken } = await AdminUserTest.createDatabaseAdmin();
      const note = await HealthNoteTest.create({
        studentId,
        deletedAt: new Date(),
      });

      const response = await TestRequest.patch(
        `/api/admin/students/${studentId}/health-notes/restore/${note.id}`,
        {},
        accessToken,
      );

      expect(response.status).toBe(403);
    });

    it("should reject (400) restoring a health note that isn't deleted", async () => {
      const { accessToken } = await AdminUserTest.createSuperAdmin();
      const note = await HealthNoteTest.create({ studentId });

      const response = await TestRequest.patch(
        `/api/admin/students/${studentId}/health-notes/restore/${note.id}`,
        {},
        accessToken,
      );

      expect(response.status).toBe(400);
    });
  });
});
