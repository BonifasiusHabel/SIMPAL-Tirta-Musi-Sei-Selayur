import { apiOk, handleApiError } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { changeOwnPassword } from '@/services/auth.service';

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    const body = await request.json();
    const meta = extractClientMeta(request);
    const result = await changeOwnPassword(session, body, meta);

    return apiOk({
      message: 'Kata sandi berhasil diperbarui.',
      revokedOtherSessions: result.revokedOtherSessions,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
