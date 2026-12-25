import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { getSurveyDetail, updateSurvey } from '@/services/surveys.service';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(request, [
      'SURVEYOR',
      'PENGAWAS',
      'CS',
      'ADMIN',
      'OPERATOR',
      'PIMPINAN',
    ]);
    const { id } = await context.params;
    const detail = await getSurveyDetail(session.user, id);
    return apiOk(detail);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(request, ['SURVEYOR', 'PENGAWAS']);
    const { id } = await context.params;
    const body = await request.json();
    const meta = extractClientMeta(request);
    const updated = await updateSurvey(session.user, id, body, meta);
    return apiOk(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
