import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { updateReferenceData } from '@/services/reference-data.service';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ type: string; id: string }> }
) {
  try {
    const session = await requireRoles(request, ['ADMIN']);
    const { type, id } = await context.params;
    const body = await request.json();
    const meta = extractClientMeta(request);
    const updated = await updateReferenceData(
      session.user,
      type,
      id,
      body,
      meta
    );
    return apiOk(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
