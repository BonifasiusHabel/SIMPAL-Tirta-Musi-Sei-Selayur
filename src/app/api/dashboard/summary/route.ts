import { apiOk, handleApiError } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import {
  getDashboardSummary,
  parseDashboardDateRange,
} from '@/services/dashboard.service';

export async function GET(request: Request) {
  try {
    const session = await requireAuth(request);
    const range = parseDashboardDateRange(request);
    const summary = await getDashboardSummary(session.user, range);
    return apiOk(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
