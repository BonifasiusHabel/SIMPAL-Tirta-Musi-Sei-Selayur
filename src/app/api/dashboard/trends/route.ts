import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import {
  getDashboardTrends,
  parseDashboardDateRange,
} from '@/services/dashboard.service';

export async function GET(request: Request) {
  try {
    await requireRoles(request, ['PENGAWAS', 'PIMPINAN', 'ADMIN']);
    const range = parseDashboardDateRange(request);
    const trends = await getDashboardTrends(range);
    return apiOk(trends);
  } catch (error) {
    return handleApiError(error);
  }
}
