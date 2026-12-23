import { apiOk, handleApiError } from '@/lib/api-response';
import { requireAuth, requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import {
  getCustomerDetailWithHistory,
  updateCustomer,
} from '@/services/customers.service';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(request);
    const { id } = await context.params;
    const detail = await getCustomerDetailWithHistory(session.user, id);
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
    const session = await requireRoles(request, ['CS', 'ADMIN']);
    const { id } = await context.params;
    const body = await request.json();
    const meta = extractClientMeta(request);
    const updated = await updateCustomer(session.user, id, body, meta);
    return apiOk(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
