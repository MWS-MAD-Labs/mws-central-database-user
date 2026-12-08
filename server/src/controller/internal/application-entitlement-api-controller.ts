import { ApplicationTaxonomyService } from "../../service/application-taxonomy-service";
import { ApplicationOnboardingService } from "../../service/application-onboarding-service";
import type { Context } from "hono";
import { ResponseError } from "../../error/response-error";
import { ApplicationPermissionService, resolveApplicationId } from "../../service/application-permission-service";
import { ApplicationAccessService, ApplicationEntitlementService } from "../../service/application-entitlement-service";
import type { ApiClientVariables } from "../../type/hono-context";
import { getAuditRequestContext } from "../../utils/audit-request-context";
import { ApplicationUnitAssignmentService } from "../../service/application-unit-assignment-service";
import { ApplicationMentorAssignmentService } from "../../service/application-mentor-assignment-service";

export class ApplicationEntitlementApiController {
  static async mentorAssignments(c: Context<{ Variables: ApiClientVariables }>) {
    const applicationId = await resolveApplicationId(c.var.clientId, c.req.query("application_id"));
    const assignments = await ApplicationMentorAssignmentService.listEffective(applicationId, {
      mentor_person_id: c.req.query("mentor_person_id") || undefined,
      mentee_person_id: c.req.query("mentee_person_id") || undefined,
    });
    return c.json({ data: { application_id: applicationId, assignments } });
  }

  static async unitAssignments(c: Context<{ Variables: ApiClientVariables }>) {
    const applicationId = await resolveApplicationId(c.var.clientId, c.req.query("application_id"));
    const { assignments, managedSets } = await ApplicationUnitAssignmentService.listActive(applicationId);
    return c.json({
      success: true,
      data: assignments.map((row) => ({
        person_id: row.person_id,
        unit_id: row.unit_id,
        permission_key: row.permission_key,
      })),
      managed: managedSets.map((set) => ({
        unit_id: set.unit_id,
        permission_key: set.permission_key,
      })),
    });
  }

  static async lookup(c: Context<{ Variables: ApiClientVariables }>) {
    const personId = c.req.query("person_id");
    if (!personId) throw new ResponseError(400, "Query parameter 'person_id' is required");
    const applicationId = await resolveApplicationId(c.var.clientId, c.req.query("application_id"));

    const response = await ApplicationEntitlementService.lookup(
      {
        clientId: c.var.clientId,
        clientName: c.var.clientName,
        scopes: c.var.scopes,
      },
      { person_id: personId, application_id: applicationId },
      getAuditRequestContext(c),
    );
    return c.json({ success: true, data: response });
  }

  static async lookupBatch(c: Context<{ Variables: ApiClientVariables }>) {
    let body: {
      person_id?: string;
      application_ids?: string[];
    };
    try {
      const value = await c.req.json();
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new ResponseError(400, "Request body must be a JSON object");
      }
      body = value as typeof body;
    } catch (error) {
      if (error instanceof ResponseError) throw error;
      throw new ResponseError(400, "Request body must be valid JSON");
    }
    const response = await ApplicationEntitlementService.lookupBatch(
      {
        clientId: c.var.clientId,
        clientName: c.var.clientName,
        scopes: c.var.scopes,
      },
      {
        person_id: body.person_id ?? "",
        application_ids: body.application_ids ?? [],
      },
      getAuditRequestContext(c),
    );
    return c.json({ success: true, data: response });
  }

  static async list(c: Context<{ Variables: ApiClientVariables }>) {
    const page = Number(c.req.query("page") || 1);
    const size = Number(c.req.query("size") || 100);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(size) || size < 1 || size > 200) {
      throw new ResponseError(400, "'page' must be 1 or more and 'size' between 1 and 200");
    }
    const response = await ApplicationEntitlementService.listActive(
      { clientId: c.var.clientId, clientName: c.var.clientName, scopes: c.var.scopes },
      await resolveApplicationId(c.var.clientId, c.req.query("application_id")),
      page,
      size,
      getAuditRequestContext(c),
    );
    return c.json({ success: true, data: response.data, paging: response.paging, key: response.key });
  }

  static async version(c: Context<{ Variables: ApiClientVariables }>) {
    return c.json({
      success: true,
      data: await ApplicationEntitlementService.version(
        await resolveApplicationId(c.var.clientId, c.req.query("application_id")),
      ),
    });
  }

  static async applications(c: Context<{ Variables: ApiClientVariables }>) {
    return c.json({ success: true, data: await ApplicationAccessService.applicationIds() });
  }

  static async publishedApplications(c: Context<{ Variables: ApiClientVariables }>) {
    return c.json({ success: true, data: await ApplicationOnboardingService.listPublished() });
  }

  static async publishedLogo(c: Context<{ Variables: ApiClientVariables }>) {
    const { buffer, contentType, version } = await ApplicationOnboardingService.publishedLogo(c.req.param("applicationId")!);
    const tag = `"v${version}"`;
    if (c.req.header("if-none-match") === tag) return new Response(null, { status: 304, headers: { ETag: tag } });
    return new Response(new Uint8Array(buffer), {
      headers: { "Content-Type": contentType, "Cache-Control": "private, max-age=300", ETag: tag },
    });
  }

  static async taxonomy(c: Context<{ Variables: ApiClientVariables }>) {
    return c.json({ success: true, data: await ApplicationTaxonomyService.list() });
  }

  static async syncPermissions(c: Context<{ Variables: ApiClientVariables }>) {
    const body = (await c.req.json()) as {
      permissions?: {
        key: string;
        description?: string;
        requires?: string[];
        unit_assignment?: {
          scope: "unit";
          label: string;
          mode: "explicit" | "derived_home_unit";
          exclusive_group?: string;
          include_descendants?: boolean;
        };
      }[];
      confirm_removals?: boolean;
    };
    const response = await ApplicationPermissionService.sync(
      { clientId: c.var.clientId },
      {
        application_id: await resolveApplicationId(c.var.clientId, c.req.param("applicationId")),
        permissions: body.permissions ?? [],
        confirm_removals: body.confirm_removals,
      },
      getAuditRequestContext(c),
    );
    return c.json({ success: true, data: response });
  }

  static async permissionUsage(c: Context<{ Variables: ApiClientVariables }>) {
    return c.json({
      success: true,
      data: await ApplicationPermissionService.usage(
        { clientId: c.var.clientId },
        await resolveApplicationId(c.var.clientId, c.req.param("applicationId")),
      ),
    });
  }

  static async registeredPermissions(c: Context<{ Variables: ApiClientVariables }>) {
    return c.json({
      success: true,
      data: await ApplicationPermissionService.registered(
        { clientId: c.var.clientId },
        await resolveApplicationId(c.var.clientId, c.req.param("applicationId")),
      ),
    });
  }
}
