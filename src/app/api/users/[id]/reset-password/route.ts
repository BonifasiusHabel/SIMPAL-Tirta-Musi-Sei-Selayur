import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { adminResetUserPassword } from '@/services/users.service';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(request, ['ADMIN']);
    const { id } = await context.params;
    const body = await request.json();
    const meta = extractClientMeta(request);
    const result = await adminResetUserPassword(session.user, id, body, meta);
    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
