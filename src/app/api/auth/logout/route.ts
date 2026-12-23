import { apiOk, handleApiError } from '@/lib/api-response';
import { clearSessionCookie, requireAuth } from '@/lib/auth';
import { logoutUser } from '@/services/auth.service';

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    await logoutUser(session);

    const response = apiOk({
      message: 'Berhasil keluar dari sistem.',
    });
    clearSessionCookie(response);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
