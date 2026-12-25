import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { closeComplaint } from '@/services/complaints.service';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(request, ['CS', 'PENGAWAS']);
    const { id } = await context.params;
    const body = await request.json();
    const meta = extractClientMeta(request);
    const closed = await closeComplaint(session.user, id, body, meta);
    return apiOk(closed);
  } catch (error) {
    return handleApiError(error);
  }
}
