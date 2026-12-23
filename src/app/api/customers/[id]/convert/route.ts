import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { convertCandidateToCustomer } from '@/services/customers.service';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(request, ['CS', 'PENGAWAS']);
    const { id } = await context.params;
    const text = await request.text();
    const body = text.trim() ? JSON.parse(text) : {};
    const meta = extractClientMeta(request);
    const converted = await convertCandidateToCustomer(
      session.user,
      id,
      body,
      meta
    );
    return apiOk(converted);
  } catch (error) {
    return handleApiError(error);
  }
}
