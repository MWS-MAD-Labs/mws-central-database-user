import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { prismaClient } from "../lib/prisma";
import { AdminUserTest, ApiClientTest, AuditLogTest, GradeTest, MasterDataTest, TestRequest } from "./test-utils";

const READ_SCOPE = "classes:read";

describe("subjects of a grade", () => {
  async function cleanup() {
    await prismaClient.grade.deleteMany({ where: { name: { startsWith: "TEST_GS_GRADE_" } } });
    await prismaClient.masterSubject.deleteMany({ where: { key: { startsWith: "test-gs-" } } });
    await ApiClientTest.delete();
    await AuditLogTest.delete();
    await AdminUserTest.delete();
    await MasterDataTest.delete();
  }

  let grade: { id: string; name: string };
  let math: { id: string };
  let art: { id: string };
  beforeEach(async () => {
    await cleanup();
    const masterData = await MasterDataTest.create();
    grade = await prismaClient.grade.create({ data: { name: "TEST_GS_GRADE_1", level: await GradeTest.freeLevel(), unit_id: masterData.unit.id } });
    math = await prismaClient.masterSubject.create({ data: { key: "test-gs-math", name: "TEST_GS Math", pillar: "INTELLECT" } });
    art = await prismaClient.masterSubject.create({ data: { key: "test-gs-art", name: "TEST_GS Art" } });
  });
  afterEach(cleanup);

  it("is set as a whole: the ones named stay or come, the others go, and it is audited", async () => {
    const { accessToken } = await AdminUserTest.createSuperAdmin();

    const first = await TestRequest.put(`/api/admin/grades/${grade.id}/subjects`, { subject_ids: [math.id, art.id] }, accessToken);
    expect(first.status).toBe(200);
    expect((await first.json()).data.subject_ids.sort()).toEqual([math.id, art.id].sort());

    const second = await TestRequest.put(`/api/admin/grades/${grade.id}/subjects`, { subject_ids: [art.id, art.id] }, accessToken);
    expect((await second.json()).data.subject_ids).toEqual([art.id]);
    expect(await prismaClient.gradeSubject.count({ where: { grade_id: grade.id } })).toBe(1);
    expect(await prismaClient.auditLog.count({ where: { entity_type: "Grade", entity_id: grade.id } })).toBeGreaterThanOrEqual(2);

    const listed = await TestRequest.get(`/api/admin/grades?search=TEST_GS_GRADE_`, accessToken);
    expect((await listed.json()).data[0].subject_ids).toEqual([art.id]);
  });

  it("refuses a subject that does not exist, an unknown field, a grade that does not exist, and an admin who is not a Super Admin", async () => {
    const { accessToken } = await AdminUserTest.createSuperAdmin();
    expect((await TestRequest.put(`/api/admin/grades/${grade.id}/subjects`, { subject_ids: ["nope"] }, accessToken)).status).toBe(400);
    expect((await TestRequest.put(`/api/admin/grades/${grade.id}/subjects`, { subject_ids: [], extra: 1 }, accessToken)).status).toBe(400);
    expect((await TestRequest.put(`/api/admin/grades/missing/subjects`, { subject_ids: [] }, accessToken)).status).toBe(404);
    const { accessToken: plain } = await AdminUserTest.createDatabaseAdmin(undefined, { id: "test-gs-admin", email: "test_gs_admin@millennia21.id" } as never);
    expect((await TestRequest.put(`/api/admin/grades/${grade.id}/subjects`, { subject_ids: [math.id] }, plain)).status).toBe(403);
  });

  it("keeps a subject that a grade has from being deleted", async () => {
    await prismaClient.gradeSubject.create({ data: { grade_id: grade.id, subject_id: math.id } });
    let refused = false;
    try {
      await prismaClient.masterSubject.delete({ where: { id: math.id } });
    } catch {
      refused = true;
    }
    expect(refused).toBe(true);
  });

  it("is told to the apps that sync, with the pillar, behind the classes scope", async () => {
    await prismaClient.gradeSubject.createMany({ data: [{ grade_id: grade.id, subject_id: math.id }, { grade_id: grade.id, subject_id: art.id }] });
    const { token } = await ApiClientTest.createWithToken({ scopeNames: [READ_SCOPE] });

    const response = await TestRequest.get("/api/internal/grade-subjects?size=100", undefined, { Authorization: `Bearer ${token}` });
    const body = await response.json();
    expect(response.status).toBe(200);
    const mine = body.data.filter((row: { grade_id: string }) => row.grade_id === grade.id);
    expect(mine).toEqual([
      { grade_id: grade.id, grade_name: grade.name, subject_id: art.id, subject_name: "TEST_GS Art", subject_pillar: null, subject_is_religion: false, subject_religion_coverage_mode: "ALL", subject_religion_codes: [] },
      { grade_id: grade.id, grade_name: grade.name, subject_id: math.id, subject_name: "TEST_GS Math", subject_pillar: "INTELLECT", subject_is_religion: false, subject_religion_coverage_mode: "ALL", subject_religion_codes: [] },
    ]);

    const { token: other } = await ApiClientTest.createWithToken({ scopeNames: ["employees:read"], name: "TEST_other" } as never);
    expect((await TestRequest.get("/api/internal/grade-subjects", undefined, { Authorization: `Bearer ${other}` })).status).toBe(403);
    expect((await TestRequest.get("/api/internal/grade-subjects?size=0", undefined, { Authorization: `Bearer ${token}` })).status).toBe(400);
  });
});
