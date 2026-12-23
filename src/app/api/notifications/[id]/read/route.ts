import { apiOk, handleApiError } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { markNotificationAsRead } from '@/services/notifications.service';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(request);
    const { id } = await context.params;
    const updated = await markNotificationAsRead(session.user, id);
    return apiOk(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
