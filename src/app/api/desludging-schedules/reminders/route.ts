import { NextResponse } from 'next/server';
import { handleApiError, serializeData } from '@/lib/api-response';
import { requireRoles } from '@/lib/auth';
import { parseListQuery } from '@/lib/pagination';
import { listPeriodicDesludgingReminders } from '@/services/desludging.service';

export async function GET(request: Request) {
  try {
    const session = await requireRoles(request, ['PENGAWAS', 'CS', 'ADMIN']);
    const query = parseListQuery(request);
    const result = await listPeriodicDesludgingReminders(session.user, query);
    const safePageSize = result.pageSize > 0 ? result.pageSize : 20;
    const totalPages =
      result.totalItems === 0 ? 0 : Math.ceil(result.totalItems / safePageSize);

    return NextResponse.json(
      {
        data: serializeData(result.items),
        page: result.page,
        pageSize: safePageSize,
        totalItems: result.totalItems,
        totalPages,
        config: result.config,
      },
      { status: 200 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
