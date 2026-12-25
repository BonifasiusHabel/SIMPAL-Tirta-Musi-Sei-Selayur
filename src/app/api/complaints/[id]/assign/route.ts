import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { assignComplaint } from '@/services/complaints.service';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(request, ['CS', 'PENGAWAS']);
    const { id } = await context.params;
    const body = await request.json();
    const meta = extractClientMeta(request);
    const updated = await assignComplaint(session.user, id, body, meta);
    return apiOk(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
