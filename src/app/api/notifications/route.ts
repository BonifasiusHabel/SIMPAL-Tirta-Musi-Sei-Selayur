import { apiPaginated, handleApiError } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { parseListQuery } from '@/lib/pagination';
import { listUserNotifications } from '@/services/notifications.service';

export async function GET(request: Request) {
  try {
    const session = await requireAuth(request);
    const query = parseListQuery(request);
    const result = await listUserNotifications(session.user, query);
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
