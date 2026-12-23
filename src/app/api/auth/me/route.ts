import { apiOk, handleApiError } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';

export async function GET(request: Request) {
  try {
    const session = await requireAuth(request);
    return apiOk(session.user);
  } catch (error) {
    return handleApiError(error);
  }
}
