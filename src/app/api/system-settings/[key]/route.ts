import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { upsertSystemSetting } from '@/services/system-settings.service';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ key: string }> }
) {
  try {
    const session = await requireRoles(request, ['ADMIN']);
    const { key } = await context.params;
    const body = await request.json();
    const meta = extractClientMeta(request);
    const updated = await upsertSystemSetting(
      session.user,
      decodeURIComponent(key),
      body,
      meta
    );
    return apiOk(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
