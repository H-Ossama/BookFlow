import { Request } from 'express';

/**
 * Resolve the tenant a request is allowed to act on.
 *
 * The tenant boundary is `companyId` derived from the JWT. Client-supplied
 * `companyId` values (query/body) are only honored for unauthenticated public
 * reads and for SUPER_ADMIN, the sole cross-tenant actor.
 */
export function resolveTenantCompanyId(req: Request): string | undefined {
  const requested =
    (req.query.companyId as string | undefined) ||
    (req.body && (req.body.companyId as string | undefined)) ||
    undefined;

  if (!req.user) return requested;

  if (req.user.role === 'SUPER_ADMIN') {
    return requested || req.user.companyId || undefined;
  }

  return req.user.companyId || undefined;
}
