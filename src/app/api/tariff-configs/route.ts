import {
  apiCreated,
  apiPaginated,
  handleApiError,
} from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { parseListQuery } from '@/lib/pagination';
import {
  createTariffConfig,
  listTariffConfigs,
} from '@/services/waste-disposals.service';

export async function GET(request: Request) {
  try {
    const session = await requireRoles(request, [
      'ADMIN',
      'PENGAWAS',
      'OPERATOR',
    ]);
    const url = new URL(request.url);
    const baseQuery = parseListQuery(url);
    const serviceType =
      url.searchParams.get('serviceType')?.trim() || undefined;

    const result = await listTariffConfigs(session.user, {
      ...baseQuery,
      serviceType,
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

export async function POST(request: Request) {
  try {
    const session = await requireRoles(request, ['ADMIN']);
    const body = await request.json();
    const meta = extractClientMeta(request);
    const created = await createTariffConfig(session.user, body, meta);
    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
