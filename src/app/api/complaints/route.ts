import {
  apiCreated,
  apiPaginated,
  handleApiError,
} from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { extractClientMeta } from '@/lib/audit';
import { parseListQuery } from '@/lib/pagination';
import {
  createComplaint,
  listComplaints,
} from '@/services/complaints.service';

export async function GET(request: Request) {
  try {
    const session = await requireRoles(request, [
      'ADMIN',
      'OPERATOR',
      'PETUGAS_L2T',
      'CS',
      'PENGAWAS',
      'PIMPINAN',
    ]);
    const url = new URL(request.url);
    const baseQuery = parseListQuery(url);
    const priority = url.searchParams.get('priority')?.trim() || undefined;
    const complaintCategoryId =
      url.searchParams.get('complaintCategoryId')?.trim() || undefined;
    const customerId = url.searchParams.get('customerId')?.trim() || undefined;
    const overdue = url.searchParams.get('overdue')?.trim() || undefined;

    const result = await listComplaints(session.user, {
      ...baseQuery,
      priority,
      complaintCategoryId,
      customerId,
      overdue,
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
    const session = await requireRoles(request, ['CS']);
    const body = await request.json();
    const meta = extractClientMeta(request);
    const created = await createComplaint(session.user, body, meta);
    return apiCreated(created);
  } catch (error) {
    return handleApiError(error);
  }
}
