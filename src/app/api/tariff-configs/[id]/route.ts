import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { updateTariffConfig } from '@/services/waste-disposals.service';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(request, ['ADMIN']);
    const { id } = await context.params;
    const body = await request.json();
    const meta = extractClientMeta(request);
    const updated = await updateTariffConfig(session.user, id, body, meta);
    return apiOk(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
