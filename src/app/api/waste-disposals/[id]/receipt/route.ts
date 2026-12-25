import { apiCreated, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { issueWasteDisposalReceipt } from '@/services/waste-disposals.service';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(request, ['OPERATOR']);
    const { id } = await context.params;
    const meta = extractClientMeta(request);
    const issued = await issueWasteDisposalReceipt(session.user, id, meta);
    return apiCreated(issued);
  } catch (error) {
    return handleApiError(error);
  }
}
