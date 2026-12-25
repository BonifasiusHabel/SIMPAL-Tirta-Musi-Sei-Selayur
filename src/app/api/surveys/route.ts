import {
  apiCreated,
  apiPaginated,
  handleApiError,
} from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { parseListQuery } from '@/lib/pagination';
import { createSurvey, listSurveys } from '@/services/surveys.service';

export async function GET(request: Request) {
  try {
    const session = await requireRoles(request, [
      'SURVEYOR',
      'PENGAWAS',
      'CS',
      'ADMIN',
      'OPERATOR',
      'PIMPINAN',
    ]);
    const url = new URL(request.url);
    const baseQuery = parseListQuery(url);
    const sourceSystem =
      url.searchParams.get('sourceSystem')?.trim() || undefined;
    const willingToSubscribe =
      url.searchParams.get('willingToSubscribe')?.trim() || undefined;
    const customerId = url.searchParams.get('customerId')?.trim() || undefined;

    const result = await listSurveys(session.user, {
      ...baseQuery,
      sourceSystem,
      willingToSubscribe,
      customerId,
    });

    return apiPaginated(
      result.items,
      result.page,
      result.pageSize,
      result.totalItems
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireRoles(request, ['SURVEYOR']);
    const body = await request.json();
    const meta = extractClientMeta(request);
    const created = await createSurvey(session.user, body, meta);
    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
