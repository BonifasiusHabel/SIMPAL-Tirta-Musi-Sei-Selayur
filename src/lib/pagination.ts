import { z } from 'zod';
import { AppError } from '@/lib/api-response';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const listQuerySchema = z.object({
  page: z.coerce
    .number({ invalid_type_error: 'Parameter page harus berupa angka bulat.' })
    .int('Parameter page harus berupa angka bulat.')
    .min(1, 'Parameter page minimal 1.')
    .default(1),
  pageSize: z.coerce
    .number({ invalid_type_error: 'Parameter pageSize harus berupa angka bulat.' })
    .int('Parameter pageSize harus berupa angka bulat.')
    .min(1, 'Parameter pageSize minimal 1.')
    .max(100, 'Parameter pageSize maksimal 100.')
    .default(20),
  search: z.string().trim().max(200, 'Kata kunci pencarian maksimal 200 karakter.').default(''),
  sort: z
    .string()
    .trim()
    .max(100, 'Parameter sort terlalu panjang.')
    .default(''),
  status: z.string().trim().max(100, 'Parameter status terlalu panjang.').default(''),
  dateFrom: z
    .string()
    .trim()
    .refine((v) => v === '' || ISO_DATE_REGEX.test(v), {
      message: 'Format dateFrom harus YYYY-MM-DD.',
    })
    .default(''),
  dateTo: z
    .string()
    .trim()
    .refine((v) => v === '' || ISO_DATE_REGEX.test(v), {
      message: 'Format dateTo harus YYYY-MM-DD.',
    })
    .default(''),
});

export type ListQueryParams = z.infer<typeof listQuerySchema>;

export function parseListQuery(requestOrUrl: Request | URL | URLSearchParams): ListQueryParams {
  let searchParams: URLSearchParams;
  if (requestOrUrl instanceof URLSearchParams) {
    searchParams = requestOrUrl;
  } else if (requestOrUrl instanceof URL) {
    searchParams = requestOrUrl.searchParams;
  } else {
    searchParams = new URL(requestOrUrl.url).searchParams;
  }

  const raw: Record<string, string> = {};
  for (const key of ['page', 'pageSize', 'search', 'sort', 'status', 'dateFrom', 'dateTo']) {
    const val = searchParams.get(key);
    if (val !== null && val !== '') {
      raw[key] = val;
    }
  }

  const parsed = listQuerySchema.parse(raw);

  if (parsed.dateFrom && parsed.dateTo && parsed.dateFrom > parsed.dateTo) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Rentang tanggal tidak valid: dateFrom tidak boleh melebihi dateTo.',
      400,
      [{ field: 'dateFrom', message: 'Tanggal awal tidak boleh melebihi tanggal akhir.' }]
    );
  }

  return parsed;
}

export function buildDateRangeFilter(
  dateFrom: string,
  dateTo: string
): { gte?: Date; lte?: Date } | undefined {
  if (!dateFrom && !dateTo) {
    return undefined;
  }
  const range: { gte?: Date; lte?: Date } = {};
  if (dateFrom) {
    range.gte = new Date(`${dateFrom}T00:00:00.000+07:00`);
  }
  if (dateTo) {
    range.lte = new Date(`${dateTo}T23:59:59.999+07:00`);
  }
  return range;
}

export function parseSortOrder<TField extends string>(
  sortParam: string,
  allowedFields: readonly TField[],
  defaultField: TField,
  defaultDir: 'asc' | 'desc' = 'desc'
): Record<TField, 'asc' | 'desc'> {
  if (!sortParam) {
    return { [defaultField]: defaultDir } as Record<TField, 'asc' | 'desc'>;
  }
  const [rawField, rawDir] = sortParam.split(':');
  const dir: 'asc' | 'desc' =
    rawDir?.toLowerCase() === 'asc'
      ? 'asc'
      : rawDir?.toLowerCase() === 'desc'
        ? 'desc'
        : defaultDir;

  if (rawField && (allowedFields as readonly string[]).includes(rawField)) {
    return { [rawField as TField]: dir } as Record<TField, 'asc' | 'desc'>;
  }

  throw new AppError(
    'VALIDATION_ERROR',
    `Kolom pengurutan '${rawField}' tidak didukung.`,
    400,
    [
      {
        field: 'sort',
        message: `Kolom pengurutan harus salah satu dari: ${allowedFields.join(', ')}.`,
      },
    ]
  );
}
