import {
  apiCreated,
  apiPaginated,
  handleApiError,
} from '@/lib/api-response';
import { requireAuth, requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { parseListQuery } from '@/lib/pagination';
import {
  createCustomer,
  listCustomers,
} from '@/services/customers.service';

export async function GET(request: Request) {
  try {
    const session = await requireAuth(request);
    const url = new URL(request.url);
    const baseQuery = parseListQuery(url);
    const serviceAreaId =
      url.searchParams.get('serviceAreaId')?.trim() || undefined;
    const serviceType =
      url.searchParams.get('serviceType')?.trim() || undefined;

    const result = await listCustomers(session.user, {
      ...baseQuery,
      serviceAreaId,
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
    const session = await requireRoles(request, ['CS', 'ADMIN']);
    const body = await request.json();
    const meta = extractClientMeta(request);
    const created = await createCustomer(session.user, body, meta);
    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
