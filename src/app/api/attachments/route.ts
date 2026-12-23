import { apiCreated, handleApiError } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { uploadAttachment } from '@/services/attachments.service';

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    const formData = await request.formData();
    const meta = extractClientMeta(request);
    const created = await uploadAttachment(session.user, formData, meta);
    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
