import { apiOk, handleApiError } from '@/lib/api-response';
import { setSessionCookie } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { loginUser } from '@/services/auth.service';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const meta = extractClientMeta(request);
    const result = await loginUser(body, meta);

    const response = apiOk({
      user: result.user,
      token: result.signedToken,
      expiresAt: result.expiresAt,
    });

    setSessionCookie(response, result.signedToken, result.expiresAt);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
