import { apiPaginated, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { parseListQuery } from '@/lib/pagination';
import { listAuditLogs } from '@/services/audit-logs.service';

export async function GET(request: Request) {
  try {
    await requireRoles(request, ['ADMIN', 'PENGAWAS']);
    const url = new URL(request.url);
    const baseQuery = parseListQuery(url);
    const entityType = url.searchParams.get('entityType')?.trim() || undefined;
    const actorId = url.searchParams.get('actorId')?.trim() || undefined;

    const result = await listAuditLogs({
      ...baseQuery,
      entityType,
      actorId,
    });

    return apiPaginated(
      result.items,
      result.page,
      result.pageSize,
      result.totalItems
    );
  } catch (error) {
    return handleApiError(error);
  }
}
