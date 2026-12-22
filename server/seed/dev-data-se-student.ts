// One made-up Junior High student who needs special education, for building the IEP of Learnspace locally.
// The SE teacher (GPK) is not set here: assign one in Central. Run with --clean to take the student away.
import {
  AcademicYearStatus,
  ClassStatus,
  EnrollmentStatus,
  Gender,
  ParentType,
  PersonType,
  Religion,
  SpecialNeedType,
  StudentStatus,
} from "../src/generated/prisma/client";
import { prismaClient } from "../src/lib/prisma";

const GRADE_NAME = "Grade 8";
const CLASS_NAME = "Rinjani";
const STUDENT_EMAIL = "dev.se.student@mws-dev.local";
const STUDENT_NIS = "9990801";

const NEEDS: { need_type: SpecialNeedType; description: string }[] = [
  {
    need_type: SpecialNeedType.SOCIAL_EMOTIONAL,
    description:
      "Mudah kehilangan fokus dalam kerja kelompok yang aktif dan butuh pengingat guru untuk kembali tenang. Belum sepenuhnya memahami batasan ruang personal saat berinteraksi dengan teman sebaya.",
  },
  {
    need_type: SpecialNeedType.LEARNING,
    description:
      "Menulis dengan tempo terlalu cepat sehingga sering salah eja dan ada kata yang tertinggal, belum terbiasa self-editing. Sering berhenti menulis bila tidak menemukan kosakata yang tepat. Belum mampu menyusun jadwal kerja proyek secara mandiri.",
  },
  {
    need_type: SpecialNeedType.COMMUNICATION,
    description:
      "Belum berinisiatif meminta bantuan atau waktu jeda secara asertif saat lelah, cenderung menebak jawaban ketika energinya menurun.",
  },
];

async function main() {
  const year = await prismaClient.academicYear.findFirst({ where: { status: AcademicYearStatus.ACTIVE }, select: { id: true, name: true } });
  if (!year) throw new Error("No active academic year in Central");
  const grade = await prismaClient.grade.findUnique({ where: { name: GRADE_NAME }, select: { id: true, name: true } });
  if (!grade) throw new Error(`${GRADE_NAME} is not in Central`);

  const klass = await prismaClient.class.upsert({
    where: { name_academic_year_id: { name: CLASS_NAME, academic_year_id: year.id } },
    update: {},
    create: { name: CLASS_NAME, grade_id: grade.id, academic_year_id: year.id, status: ClassStatus.ACTIVE },
  });

  let person = await prismaClient.person.findUnique({ where: { email: STUDENT_EMAIL }, include: { student: true } });
  if (!person) {
    person = await prismaClient.person.create({
      data: {
        full_name: "Arkana Wiratama",
        nick_name: "Arka",
        email: STUDENT_EMAIL,
        person_type: PersonType.STUDENT,
        gender: Gender.MALE,
        religion: Religion.ISLAM,
        birth_place: "Tangerang",
        birth_date: new Date("2012-05-14"),
        student: {
          create: {
            nis: STUDENT_NIS,
            status: StudentStatus.ACTIVE,
            sn: true,
            current_grade_id: grade.id,
            current_class_id: klass.id,
            join_grade_id: grade.id,
            join_academic_year_id: year.id,
          },
        },
      },
      include: { student: true },
    });
  }
  const student = person.student!;

  const enrolled = await prismaClient.studentClassEnrollment.findFirst({ where: { student_id: student.id, academic_year_id: year.id, deleted_at: null } });
  if (!enrolled) {
    await prismaClient.studentClassEnrollment.create({
      data: {
        student_id: student.id,
        academic_year_id: year.id,
        class_id: klass.id,
        grade_id: grade.id,
        grade_level: grade.name,
        class_name_snapshot: klass.name,
        enrollment_status: EnrollmentStatus.ACTIVE,
      },
    });
  }

  if ((await prismaClient.parentGuardian.count({ where: { student_id: student.id } })) === 0) {
    await prismaClient.parentGuardian.createMany({
      data: [
        { student_id: student.id, type: ParentType.FATHER, full_name: "Bimo Wiratama", phone: "081200000801", email: "bimo.wiratama@mws-dev.local", address: "Jl. Kenari Raya No. 8, Ciputat", is_primary: true },
        { student_id: student.id, type: ParentType.MOTHER, full_name: "Laras Wiratama", phone: "081200000802", email: "laras.wiratama@mws-dev.local", address: "Jl. Kenari Raya No. 8, Ciputat", is_primary: false },
      ],
    });
  }

  const profile = await prismaClient.studentSpecialNeedsProfile.upsert({
    where: { student_id: student.id },
    update: {},
    create: {
      student_id: student.id,
      learning_support_summary: "Kelas reguler dengan bantuan guru pembimbing khusus; sesi one on one 2 sampai 3 kali seminggu.",
      accommodations: "Planner harian, chunking tugas panjang, instruksi tertulis ringkas, waktu tambahan untuk self-editing, jeda sesuai kebutuhan.",
      identified_date: new Date("2025-07-14"),
    },
  });
  await prismaClient.studentSpecialNeed.createMany({ data: NEEDS.map((need) => ({ ...need, profile_id: profile.id })), skipDuplicates: true });

  console.log(`SE student ${person.full_name} (NIS ${STUDENT_NIS}) in ${grade.name} ${klass.name}, ${year.name}`);
  console.log(`Student id ${student.id}. Set the SE teacher (GPK) in Central, then sync Learnspace.`);
}

async function clean() {
  const person = await prismaClient.person.findUnique({ where: { email: STUDENT_EMAIL }, include: { student: true } });
  if (person?.student) {
    const id = person.student.id;
    await prismaClient.studentSupportAssignment.deleteMany({ where: { student_id: id } });
    await prismaClient.studentSpecialNeedsProfile.deleteMany({ where: { student_id: id } });
    await prismaClient.parentGuardian.deleteMany({ where: { student_id: id } });
    await prismaClient.studentClassEnrollment.deleteMany({ where: { student_id: id } });
    await prismaClient.student.delete({ where: { id } });
  }
  if (person) await prismaClient.person.delete({ where: { id: person.id } });
  console.log(person ? `Removed ${person.full_name}` : "Nothing to remove");
}

const run = process.argv.includes("--clean") ? clean : main;

run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prismaClient.$disconnect();
  });
