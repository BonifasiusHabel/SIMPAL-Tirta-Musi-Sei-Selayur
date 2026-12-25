import { apiOk, handleApiError } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import {
  getWasteDisposalsRecap,
  parseRecapDateRange,
} from '@/services/waste-disposals.service';

export async function GET(request: Request) {
  try {
    const session = await requireRoles(request, [
      'OPERATOR',
      'PENGAWAS',
      'PIMPINAN',
      'ADMIN',
    ]);
    const range = parseRecapDateRange(request);
    const recap = await getWasteDisposalsRecap(session.user, range);
    return apiOk(recap);
  } catch (error) {
    return handleApiError(error);
  }
}
