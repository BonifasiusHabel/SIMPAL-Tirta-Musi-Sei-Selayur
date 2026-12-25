import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { cancelWasteDisposal } from '@/services/waste-disposals.service';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(request, ['OPERATOR']);
    const { id } = await context.params;
    const body = await request.json();
    const meta = extractClientMeta(request);
    const cancelled = await cancelWasteDisposal(session.user, id, body, meta);
    return apiOk(cancelled);
  } catch (error) {
    return handleApiError(error);
  }
}
