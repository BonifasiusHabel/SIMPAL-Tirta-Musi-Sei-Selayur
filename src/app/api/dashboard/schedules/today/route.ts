import { apiOk, handleApiError } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { getTodayAndUpcomingSchedules } from '@/services/desludging.service';

export async function GET(request: Request) {
  try {
    const session = await requireAuth(request);
    const data = await getTodayAndUpcomingSchedules(session.user);
    return apiOk(data);
  } catch (error) {
    return handleApiError(error);
  }
}
