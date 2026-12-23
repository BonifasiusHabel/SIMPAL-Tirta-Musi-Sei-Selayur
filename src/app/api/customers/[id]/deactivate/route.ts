import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { deactivateCustomer } from '@/services/customers.service';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(request, ['CS', 'ADMIN']);
    const { id } = await context.params;
    const body = await request.json();
    const meta = extractClientMeta(request);
    const deactivated = await deactivateCustomer(session.user, id, body, meta);
    return apiOk(deactivated);
  } catch (error) {
    return handleApiError(error);
  }
}
