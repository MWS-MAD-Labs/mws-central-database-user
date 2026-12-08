import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { randomBytes } from "crypto";
import { API_SCOPES } from "../constants/api-scopes";
import { prismaClient } from "../lib/prisma";
import { AdminUserTest, ApiClientTest, EmployeeTest, MasterDataTest, TestRequest } from "./test-utils";

describe("application mentor assignments", () => {
  let appId: string;

  async function cleanup() {
    await prismaClient.applicationMentorAssignment.deleteMany({ where: { application_id: { startsWith: "test-mentor-" } } });
    await EmployeeTest.delete();
    await ApiClientTest.delete();
    await AdminUserTest.delete();
    await MasterDataTest.delete();
  }

  beforeEach(async () => {
    appId = `test-mentor-${randomBytes(4).toString("hex")}`;
    await cleanup();
  });

  afterEach(cleanup);

  async function setup() {
    const master = await MasterDataTest.create();
    const make = (name: string) =>
      EmployeeTest.create({
        email: `mentor-${name}-${randomBytes(3).toString("hex")}@millennia21.id`,
        unitId: master.unit.id,
        jobPositionId: master.position.id,
        jobLevelId: master.level.id,
        buildingId: master.building.id,
      });
    const [mentee, mentorA, mentorB] = [await make("mentee"), await make("a"), await make("b")];
    const { accessToken } = await AdminUserTest.createSuperAdmin(master.unit.id, {
      id: `test-mentor-admin-${randomBytes(3).toString("hex")}`,
      email: `test_mentor_admin_${randomBytes(3).toString("hex")}@millennia21.id`,
    });
    return { mentee, mentorA, mentorB, accessToken };
  }

  it("keeps one active mentor per staff member and preserves history", async () => {
    const { mentee, mentorA, mentorB, accessToken } = await setup();
    const endpoint = `/api/admin/application-access/apps/${appId}/mentor-assignments`;

    const first = await TestRequest.post<any>(endpoint, { mentee_person_id: mentee.id, mentor_person_id: mentorA.id }, accessToken);
    expect(first.status).toBe(200);
    const duplicate = await TestRequest.post<any>(endpoint, { mentee_person_id: mentee.id, mentor_person_id: mentorA.id }, accessToken);
    expect(duplicate.status).toBe(409);
    const self = await TestRequest.post<any>(endpoint, { mentee_person_id: mentee.id, mentor_person_id: mentee.id }, accessToken);
    expect(self.status).toBe(400);

    const replaced = await TestRequest.post<any>(endpoint, { mentee_person_id: mentee.id, mentor_person_id: mentorB.id }, accessToken);
    expect(replaced.status).toBe(200);

    const listed = await (await TestRequest.get(endpoint, accessToken)).json();
    expect(listed.data.assignments).toHaveLength(1);
    expect(listed.data.assignments[0].mentor.person_id).toBe(mentorB.id);

    const history = await (await TestRequest.get(`${endpoint}/history?mentee_person_id=${mentee.id}`, accessToken)).json();
    expect(history.data).toHaveLength(2);
    expect(history.data.filter((row: { ended_at: string | null }) => row.ended_at)).toHaveLength(1);

    const { token } = await ApiClientTest.createWithToken({ scopeNames: [API_SCOPES.APPLICATION_ENTITLEMENTS_READ] });
    const internalUrl = `/api/internal/application-entitlements/mentor-assignments?application_id=${appId}&mentor_person_id=${mentorB.id}`;
    const internal = await (await TestRequest.get(internalUrl, undefined, { Authorization: `Bearer ${token}` })).json();
    expect(internal.data.assignments).toEqual([
      expect.objectContaining({ mentee: expect.objectContaining({ person_id: mentee.id }) }),
    ]);

    // A mentor who leaves keeps the row but stops being effective.
    await prismaClient.employee.update({ where: { person_id: mentorB.id }, data: { status: "RESIGNED" } });
    const afterLeave = await (await TestRequest.get(internalUrl, undefined, { Authorization: `Bearer ${token}` })).json();
    expect(afterLeave.data.assignments).toEqual([]);
    const adminView = await (await TestRequest.get(endpoint, accessToken)).json();
    expect(adminView.data.assignments[0].effective).toBe(false);

    const ended = await TestRequest.post<any>(`${endpoint}/${adminView.data.assignments[0].id}/end`, {}, accessToken);
    expect(ended.status).toBe(200);
    const empty = await (await TestRequest.get(endpoint, accessToken)).json();
    expect(empty.data.assignments).toEqual([]);
  });

  it("sets the mentee list of a mentor and moves mentees from their old mentor", async () => {
    const { mentee, mentorA, mentorB, accessToken } = await setup();
    const base = `/api/admin/application-access/apps/${appId}`;
    expect((await TestRequest.put<any>(`${base}/mentors/${mentorA.id}/mentees`, { mentee_person_ids: [mentee.id, mentorB.id] }, accessToken)).status).toBe(200);
    expect((await TestRequest.put<any>(`${base}/mentors/${mentorB.id}/mentees`, { mentee_person_ids: [mentee.id] }, accessToken)).status).toBe(200);
    expect((await TestRequest.put<any>(`${base}/mentors/${mentorA.id}/mentees`, { mentee_person_ids: [] }, accessToken)).status).toBe(200);

    const listed = await (await TestRequest.get(`${base}/mentor-assignments`, accessToken)).json();
    expect(listed.data.assignments).toHaveLength(1);
    expect(listed.data.assignments[0].mentor.person_id).toBe(mentorB.id);
    const history = await (await TestRequest.get(`${base}/mentor-assignments/history`, accessToken)).json();
    expect(history.data).toHaveLength(3);
  });

  it("allows mentor chains but rejects loops", async () => {
    const { mentee, mentorA, mentorB, accessToken } = await setup();
    const base = `/api/admin/application-access/apps/${appId}/mentors`;
    // A mentors B, B mentors the staff member: a chain is fine.
    expect((await TestRequest.put<any>(`${base}/${mentorA.id}/mentees`, { mentee_person_ids: [mentorB.id] }, accessToken)).status).toBe(200);
    expect((await TestRequest.put<any>(`${base}/${mentorB.id}/mentees`, { mentee_person_ids: [mentee.id] }, accessToken)).status).toBe(200);
    // B mentoring A, or the staff member mentoring A, would loop.
    expect((await TestRequest.put<any>(`${base}/${mentorB.id}/mentees`, { mentee_person_ids: [mentee.id, mentorA.id] }, accessToken)).status).toBe(400);
    expect((await TestRequest.put<any>(`${base}/${mentee.id}/mentees`, { mentee_person_ids: [mentorA.id] }, accessToken)).status).toBe(400);
  });
});
