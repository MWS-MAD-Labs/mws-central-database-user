import {
  PcActivityAssignmentStatus,
  PcActivityMentorAssignmentStatus,
  type Prisma,
} from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { paginate, type Pageable } from "../model/page-model";
import { IepCatalogService } from "./iep-catalog-service";
import type { IepCatalogItemResponse } from "../model/iep-catalog-model";

const date = (value: Date) => value.toISOString().slice(0, 10);

const PC_ROOM_INCLUDE = {
  activity: { select: { name: true } },
  mentors: {
    where: { deleted_at: null },
    include: {
      employee: { select: { id: true, person_id: true, person: { select: { email: true, full_name: true } } } },
      intern: { select: { id: true, person_id: true, email: true, full_name: true } },
    },
    orderBy: { start_date: "asc" },
  },
} as const;

type PcRoomWithMentors = Prisma.PcActivityRoomGetPayload<{ include: typeof PC_ROOM_INCLUDE }>;

export type LearnspacePcRoom = {
  id: string;
  name: string;
  activity_id: string;
  activity_name: string;
  academic_year_id: string;
  day: string;
  period_semester_id: string | null;
  period_half: number | null;
  start_date: string;
  end_date: string;
  mentors: {
    id: string;
    status: PcActivityMentorAssignmentStatus;
    start_date: string;
    end_date: string | null;
    workforce_member: {
      type: "EMPLOYEE" | "INTERN";
      id: string;
      person_id: string;
      email: string;
      full_name: string;
    };
  }[];
};

export type LearnspacePcPlacement = {
  id: string;
  student_id: string;
  room_id: string;
  status: PcActivityAssignmentStatus;
  start_date: string;
  end_date: string | null;
  expires_at: string | null;
};

function mentorResponse(row: PcRoomWithMentors["mentors"][number]): LearnspacePcRoom["mentors"][number] {
  if (row.employee) {
    return {
      id: row.id,
      status: row.status,
      start_date: date(row.start_date),
      end_date: row.end_date ? date(row.end_date) : null,
      workforce_member: {
        type: "EMPLOYEE",
        id: row.employee.id,
        person_id: row.employee.person_id,
        email: row.employee.person.email,
        full_name: row.employee.person.full_name,
      },
    };
  }

  if (row.intern) {
    return {
      id: row.id,
      status: row.status,
      start_date: date(row.start_date),
      end_date: row.end_date ? date(row.end_date) : null,
      workforce_member: {
        type: "INTERN",
        id: row.intern.id,
        person_id: row.intern.person_id,
        email: row.intern.email,
        full_name: row.intern.full_name,
      },
    };
  }

  throw new Error(`PC mentor ${row.id} has no workforce member`);
}

function roomResponse(room: PcRoomWithMentors): LearnspacePcRoom {
  const displayName = room.label ? `${room.activity.name} - ${room.label}` : room.activity.name;
  return {
    id: room.id,
    name: displayName.length > 150 ? displayName.slice(0, 150).trim() : displayName,
    activity_id: room.activity_id,
    activity_name: room.activity.name,
    academic_year_id: room.academic_year_id,
    day: room.day,
    period_semester_id: room.period_semester_id,
    period_half: room.period_half,
    start_date: date(room.start_date),
    end_date: date(room.end_date),
    mentors: room.mentors.map(mentorResponse),
  };
}

export class InternalLearnspaceApiService {
  static async listPcRooms(page: number, size: number): Promise<Pageable<LearnspacePcRoom>> {
    const where = { deleted_at: null } as const;
    return paginate(page, size, {
      count: () => prismaClient.pcActivityRoom.count({ where }),
      findMany: () => prismaClient.pcActivityRoom.findMany({
        where,
        include: PC_ROOM_INCLUDE,
        orderBy: [{ start_date: "desc" }, { id: "asc" }],
        skip: (page - 1) * size,
        take: size,
      }).then((rooms) => rooms.map(roomResponse)),
    });
  }

  static async listPcAssignments(page: number, size: number): Promise<Pageable<LearnspacePcPlacement>> {
    const where: Prisma.PassionConnectionActivityWhereInput = {
      deleted_at: null,
      room_id: { not: null },
      room: { deleted_at: null },
    };
    return paginate(page, size, {
      count: () => prismaClient.passionConnectionActivity.count({ where }),
      findMany: () => prismaClient.passionConnectionActivity.findMany({
        where,
        orderBy: [{ updated_at: "desc" }, { id: "asc" }],
        skip: (page - 1) * size,
        take: size,
        select: {
          id: true,
          student_id: true,
          room_id: true,
          status: true,
          start_date: true,
          end_date: true,
          expires_at: true,
        },
      }).then((rows) => rows.map((row) => ({
        id: row.id,
        student_id: row.student_id,
        room_id: row.room_id!,
        status: row.status,
        start_date: date(row.start_date),
        end_date: row.end_date ? date(row.end_date) : null,
        expires_at: row.expires_at ? date(row.expires_at) : null,
      }))),
    });
  }

  static async listIepCatalog(page: number, size: number): Promise<Pageable<IepCatalogItemResponse>> {
    return IepCatalogService.list({ page, size, include_inactive: false }, true, true);
  }
}
