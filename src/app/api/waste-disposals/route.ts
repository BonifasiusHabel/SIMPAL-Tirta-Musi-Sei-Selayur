import {
  apiCreated,
  apiPaginated,
  handleApiError,
} from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { parseListQuery } from '@/lib/pagination';
import {
  createWasteDisposal,
  listWasteDisposals,
} from '@/services/waste-disposals.service';

export async function GET(request: Request) {
  try {
    const session = await requireRoles(request, [
      'OPERATOR',
      'PENGAWAS',
      'ADMIN',
      'CS',
      'PIMPINAN',
    ]);
    const url = new URL(request.url);
    const baseQuery = parseListQuery(url);
    const thirdPartyCompanyId =
      url.searchParams.get('thirdPartyCompanyId')?.trim() || undefined;
    const wasteTypeId =
      url.searchParams.get('wasteTypeId')?.trim() || undefined;
    const paymentStatus =
      url.searchParams.get('paymentStatus')?.trim() || undefined;

    const result = await listWasteDisposals(session.user, {
      ...baseQuery,
      thirdPartyCompanyId,
      wasteTypeId,
      paymentStatus,
    });

    return apiPaginated(
      result.items,
      result.page,
      result.pageSize,
      result.totalItems
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireRoles(request, ['OPERATOR']);
    const body = await request.json();
    const meta = extractClientMeta(request);
    const created = await createWasteDisposal(session.user, body, meta);
    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
