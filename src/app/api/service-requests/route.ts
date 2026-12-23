import {
  apiCreated,
  apiPaginated,
  handleApiError,
} from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { parseListQuery } from '@/lib/pagination';
import {
  createServiceRequest,
  listServiceRequests,
} from '@/services/desludging.service';

export async function GET(request: Request) {
  try {
    const session = await requireRoles(request, [
      'ADMIN',
      'CS',
      'PENGAWAS',
      'PETUGAS_L2T',
      'OPERATOR',
      'PIMPINAN',
    ]);
    const url = new URL(request.url);
    const baseQuery = parseListQuery(url);
    const serviceType =
      url.searchParams.get('serviceType')?.trim() || undefined;
    const verificationStatus =
      url.searchParams.get('verificationStatus')?.trim() || undefined;
    const customerId =
      url.searchParams.get('customerId')?.trim() || undefined;

    const result = await listServiceRequests(session.user, {
      ...baseQuery,
      serviceType,
      verificationStatus,
      customerId,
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
    const session = await requireRoles(request, ['CS']);
    const body = await request.json();
    const meta = extractClientMeta(request);
    const created = await createServiceRequest(session.user, body, meta);
    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
