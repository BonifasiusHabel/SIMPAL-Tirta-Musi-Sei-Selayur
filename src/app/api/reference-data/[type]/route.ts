import {
  apiCreated,
  apiPaginated,
  handleApiError,
} from '@/lib/api-response';
import { requireAuth, requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { parseListQuery } from '@/lib/pagination';
import {
  createReferenceData,
  listReferenceData,
} from '@/services/reference-data.service';

export async function GET(
  request: Request,
  context: { params: Promise<{ type: string }> }
) {
  try {
    await requireAuth(request);
    const { type } = await context.params;
    const query = parseListQuery(request);
    const result = await listReferenceData(type, query);
    return apiPaginated<unknown>(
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
  context: { params: Promise<{ type: string }> }
) {
  try {
    const session = await requireRoles(request, ['ADMIN']);
    const { type } = await context.params;
    const body = await request.json();
    const meta = extractClientMeta(request);
    const created = await createReferenceData(session.user, type, body, meta);
    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
