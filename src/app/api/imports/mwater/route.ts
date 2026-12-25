import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { importMwaterSurveys } from '@/services/surveys.service';

export async function POST(request: Request) {
  try {
    const session = await requireRoles(request, ['ADMIN', 'PENGAWAS']);
    const meta = extractClientMeta(request);
    const result = await importMwaterSurveys(session.user, request, meta);
    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
