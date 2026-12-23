import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { getServiceRequestDetail } from '@/services/desludging.service';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(request, [
      'ADMIN',
      'CS',
      'PENGAWAS',
      'PETUGAS_L2T',
      'OPERATOR',
      'PIMPINAN',
    ]);
    const { id } = await context.params;
    const detail = await getServiceRequestDetail(session.user, id);
    return apiOk(detail);
  } catch (error) {
    return handleApiError(error);
  }
}
