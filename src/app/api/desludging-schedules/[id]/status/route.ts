import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { updateDesludgingScheduleStatus } from '@/services/desludging.service';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(request, ['PETUGAS_L2T', 'PENGAWAS']);
    const { id } = await context.params;
    const body = await request.json();
    const meta = extractClientMeta(request);
    const updated = await updateDesludgingScheduleStatus(
      session.user,
      id,
      body,
      meta
    );
    return apiOk(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
