import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { listSystemSettings } from '@/services/system-settings.service';

export async function GET(request: Request) {
  try {
    await requireRoles(request, ['ADMIN']);
    const items = await listSystemSettings();
    return apiOk(items);
  } catch (error) {
    return handleApiError(error);
  }
}
