import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { confirmDesludgingSchedule } from '@/services/desludging.service';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(request, ['PENGAWAS']);
    const { id } = await context.params;
    const body = await request.json();
    const meta = extractClientMeta(request);
    const confirmed = await confirmDesludgingSchedule(
      session.user,
      id,
      body,
      meta
    );
    return apiOk(confirmed);
  } catch (error) {
    return handleApiError(error);
  }
}
