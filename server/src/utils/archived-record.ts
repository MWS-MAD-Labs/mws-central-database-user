import { AdminRole } from "../generated/prisma/client";
import { ResponseError } from "../error/response-error";

// The detail of an archived record is never served. Super Admin, the only role that can restore it, is told it is
// archived (410); everyone else gets the same 404 as for an id that does not exist.
export async function notFoundOrArchived(
  admin: { role: AdminRole },
  label: string,
  isArchived: () => Promise<boolean>,
): Promise<ResponseError> {
  if (admin.role === AdminRole.SUPER_ADMIN && (await isArchived())) {
    return new ResponseError(410, `${label} is archived`);
  }
  return new ResponseError(404, `${label} not found`);
}
