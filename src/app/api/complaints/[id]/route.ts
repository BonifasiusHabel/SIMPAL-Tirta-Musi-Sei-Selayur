import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { getComplaintDetail } from '@/services/complaints.service';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(request, [
      'ADMIN',
      'OPERATOR',
      'PETUGAS_L2T',
      'CS',
      'PENGAWAS',
      'PIMPINAN',
    ]);
    const { id } = await context.params;
    const detail = await getComplaintDetail(session.user, id);
    return apiOk(detail);
  } catch (error) {
    return handleApiError(error);
  }
}
