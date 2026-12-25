import {
  apiCreated,
  apiPaginated,
  handleApiError,
} from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { parseListQuery } from '@/lib/pagination';
import {
  createCompanyVehicle,
  listCompanyVehicles,
} from '@/services/waste-disposals.service';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(request, [
      'OPERATOR',
      'PENGAWAS',
      'ADMIN',
      'CS',
      'PIMPINAN',
    ]);
    const { id } = await context.params;
    const query = parseListQuery(request);
    const result = await listCompanyVehicles(session.user, id, query);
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

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(request, ['OPERATOR', 'ADMIN']);
    const { id } = await context.params;
    const body = await request.json();
    const meta = extractClientMeta(request);
    const created = await createCompanyVehicle(session.user, id, body, meta);
    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
