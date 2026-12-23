import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { checkCustomerDuplicates } from '@/services/customers.service';

export async function GET(request: Request) {
  try {
    await requireRoles(request, ['CS', 'ADMIN']);
    const url = new URL(request.url);
    const result = await checkCustomerDuplicates(url);
    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
