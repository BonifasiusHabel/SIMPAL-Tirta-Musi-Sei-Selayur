import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { getReceiptForPrintAndIncrement } from '@/services/waste-disposals.service';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRoles(request, [
      'OPERATOR',
      'PENGAWAS',
      'ADMIN',
    ]);
    const { id } = await context.params;
    const meta = extractClientMeta(request);
    const printData = await getReceiptForPrintAndIncrement(
      session.user,
      id,
      meta
    );
    return apiOk(printData);
  } catch (error) {
    return handleApiError(error);
  }
}
