import {
  apiCreated,
  apiPaginated,
  handleApiError,
} from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { parseListQuery } from '@/lib/pagination';
import { createUser, listUsers } from '@/services/users.service';

export async function GET(request: Request) {
  try {
    await requireRoles(request, ['ADMIN']);
    const query = parseListQuery(request);
    const result = await listUsers(query);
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
    const created = await createUser(session.user, body, meta);
    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
