import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { getWasteDisposalDetail } from '@/services/waste-disposals.service';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(request, [
      'OPERATOR',
      'PENGAWAS',
      'ADMIN',
      'CS',
      'PIMPINAN',
    ]);
    const { id } = await context.params;
    const detail = await getWasteDisposalDetail(session.user, id);
    return apiOk(detail);
  } catch (error) {
    return handleApiError(error);
  }
}
