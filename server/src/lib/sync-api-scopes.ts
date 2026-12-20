import { prismaClient } from "./prisma";
import { API_SCOPES, REQUIRED_CONNECT_SCOPES, type ApiScopeName } from "../constants/api-scopes";
import { APPLICATION_INTEGRATION_PROFILES } from "../constants/application-integration-profiles";
import { getIntegrationEnvironment } from "../utils/integration-environment";

// Upsert scope definitions on boot without changing existing grants.
type ScopeDefinition = { description: string; is_sensitive?: boolean };

const SCOPE_DEFINITIONS = {
  [API_SCOPES.EMPLOYEES_READ]: { description: "Read employee profile data" },
  [API_SCOPES.STUDENTS_READ]: { description: "Read student profile data" },
  [API_SCOPES.INTERNS_READ]: { description: "Read intern profile data" },
  [API_SCOPES.STUDENTS_ACADEMIC_HISTORY_READ]: {
    description: "Read student academic history",
  },
  [API_SCOPES.STUDENTS_HEALTH_READ]: {
    description: "Read student health records",
    is_sensitive: true,
  },
  [API_SCOPES.STUDENTS_SPECIAL_EDUCATION_READ]: {
    description:
      "Read active students with completed Special Needs profiles for Special Education integration",
    is_sensitive: true,
  },
  [API_SCOPES.STUDENTS_GUARDIANS_READ]: {
    description: "Read the parents and guardians with an email address of active students, for the guardian portals of other apps",
    is_sensitive: true,
  },
  [API_SCOPES.STUDENTS_CONSENT_READ]: {
    description: "Read student consent attachments",
    is_sensitive: true,
  },
  [API_SCOPES.STUDENTS_SUPPORT_CONTACTS_READ]: {
    description: "Read a student's current class homeroom/subject teachers",
  },
  [API_SCOPES.STUDENTS_ROSTER_EXPORT_READ]: {
    description:
      "Read the full flat roster export (includes health, parent contact, and consent fields)",
    is_sensitive: true,
  },
  [API_SCOPES.CLASSES_READ]: {
    description:
      "Read every active class, independent of whether it has a teacher assigned",
  },
  [API_SCOPES.CLASS_TEACHER_ASSIGNMENTS_READ]: {
    description:
      "Read which classes a teacher's account is currently assigned to (homeroom/subject)",
  },
  [API_SCOPES.STUDENT_SUPPORT_ASSIGNMENTS_READ]: {
    description:
      "Read which students an employee is the active SE/support teacher for",
  },
  [API_SCOPES.PC_ACTIVITY_ROOMS_READ]: {
    description: "Read Passion Connection activity rooms and their mentors",
  },
  [API_SCOPES.PC_ASSIGNMENTS_READ]: {
    description: "Read Passion Connection student placements",
  },
  [API_SCOPES.IEP_CATALOG_READ]: {
    description: "Read the active IEP catalog maintained in Central",
  },
  [API_SCOPES.APPLICATION_ENTITLEMENTS_READ]: {
    description: "Read active application entitlements by stable person ID",
  },
  [API_SCOPES.APPLICATION_PERMISSIONS_WRITE]: {
    description: "Publish the permissions an application understands",
  },
} satisfies Record<ApiScopeName, ScopeDefinition>;

export async function syncApiScopes(): Promise<void> {
  await prismaClient.$transaction(async (tx) => {
    for (const name of Object.values(API_SCOPES)) {
      const definition: ScopeDefinition = SCOPE_DEFINITIONS[name];
      await tx.apiScope.upsert({
        where: { name },
        update: {
          description: definition.description,
          is_sensitive: definition.is_sensitive ?? false,
        },
        create: {
          name,
          description: definition.description,
          is_sensitive: definition.is_sensitive ?? false,
        },
      });
    }

    // Built-in profiles add missing contract scopes without removing scopes an
    // administrator added or changing the profile status.
    for (const definition of APPLICATION_INTEGRATION_PROFILES) {
      const existing = await tx.applicationIntegrationProfile.findUnique({
        where: { code: definition.code },
        select: { id: true },
      });

      const scopes = await tx.apiScope.findMany({
        where: { name: { in: [...definition.scopeNames] } },
        select: { id: true },
      });
      const profileId =
        existing?.id ??
        (
          await tx.applicationIntegrationProfile.create({
            data: {
              code: definition.code,
              name: definition.name,
              description: definition.description,
              is_system: true,
            },
          })
        ).id;
      await tx.applicationIntegrationProfileScope.createMany({
        data: scopes.map((scope) => ({
          profile_id: profileId,
          scope_id: scope.id,
        })),
        skipDuplicates: true,
      });
    }

    // A connection profile of an application always keeps the scopes every connection needs. Only added, never
    // removed, so the rest of what an admin set stays.
    const required = await tx.apiScope.findMany({ where: { name: { in: REQUIRED_CONNECT_SCOPES } }, select: { id: true } });
    const applications = await tx.application.findMany({ select: { application_id: true } });
    const connectionProfiles = await tx.applicationIntegrationProfile.findMany({
      where: { code: { in: applications.map((application) => application.application_id) } },
      select: { id: true },
    });
    await tx.applicationIntegrationProfileScope.createMany({
      data: connectionProfiles.flatMap((profile) => required.map((scope) => ({ profile_id: profile.id, scope_id: scope.id }))),
      skipDuplicates: true,
    });

    const hubProfile = await tx.applicationIntegrationProfile.findUnique({
      where: { code: "hub" },
    });
    if (hubProfile) {
      await tx.apiClient.updateMany({
        // The migration labels the existing Hub client DEVELOPMENT; correct it
        // to the server's environment. Clients moved to another profile stay put.
        where: {
          name: "MWS Hub",
          OR: [{ profile_id: null }, { profile_id: hubProfile.id }],
        },
        data: {
          profile_id: hubProfile.id,
          environment: getIntegrationEnvironment(),
          purpose: "backend",
        },
      });
    }
  });
}
