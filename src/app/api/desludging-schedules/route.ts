import {
  apiCreated,
  apiPaginated,
  handleApiError,
} from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { parseListQuery } from '@/lib/pagination';
import {
  createDesludgingSchedule,
  listDesludgingSchedules,
} from '@/services/desludging.service';

export async function GET(request: Request) {
  try {
    const session = await requireRoles(request, [
      'ADMIN',
      'PENGAWAS',
      'PETUGAS_L2T',
      'CS',
      'OPERATOR',
      'PIMPINAN',
    ]);
    const url = new URL(request.url);
    const baseQuery = parseListQuery(url);
    const serviceType =
      url.searchParams.get('serviceType')?.trim() || undefined;
    const vehicleFleetId =
      url.searchParams.get('vehicleFleetId')?.trim() || undefined;
    const officerId = url.searchParams.get('officerId')?.trim() || undefined;

    const result = await listDesludgingSchedules(session.user, {
      ...baseQuery,
      serviceType,
      vehicleFleetId,
      officerId,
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
    const session = await requireRoles(request, ['PENGAWAS']);
    const body = await request.json();
    const meta = extractClientMeta(request);
    const created = await createDesludgingSchedule(session.user, body, meta);
    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
