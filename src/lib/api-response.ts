import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: ApiErrorDetail[];
}

export interface ApiResponsePayload<T> {
  data: T;
}

export interface PaginatedResponsePayload<T> {
  data: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export class AppError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: ApiErrorDetail[];

  constructor(code: string, message: string, status = 400, details?: ApiErrorDetail[]) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const FORBIDDEN_SENSITIVE_KEYS = new Set(['passwordHash', 'password_hash', 'tokenHash', 'token_hash']);

function isDecimalLike(value: unknown): value is { toString: () => string; toNumber: () => number } {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.toNumber === 'function' &&
    typeof candidate.toString === 'function' &&
    ('d' in candidate || candidate.constructor?.name === 'Decimal')
  );
}

/**
 * Mengonversi BigInt, Prisma.Decimal, dan Date secara rekursif agar aman untuk JSON.stringify,
 * sekaligus mencabut field sensitif (passwordHash/tokenHash) sebagai lapisan pertahanan tambahan.
 */
export function serializeData<T>(input: T): unknown {
  if (input === null || input === undefined) {
    return input;
  }

  if (typeof input === 'bigint') {
    if (
      input >= BigInt(Number.MIN_SAFE_INTEGER) &&
      input <= BigInt(Number.MAX_SAFE_INTEGER)
    ) {
      return Number(input);
    }
    return input.toString();
  }

  if (input instanceof Date) {
    return input.toISOString();
  }

  if (isDecimalLike(input)) {
    return Number(input.toString());
  }

  if (Array.isArray(input)) {
    return input.map((item) => serializeData(item));
  }

  if (typeof input === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (FORBIDDEN_SENSITIVE_KEYS.has(key)) {
        continue;
      }
      result[key] = serializeData(val);
    }
    return result;
  }

  return input;
}

export function apiOk<T>(data: T, init?: ResponseInit): NextResponse<ApiResponsePayload<unknown>> {
  return NextResponse.json(
    { data: serializeData(data) },
    {
      ...init,
      status: init?.status ?? 200,
    }
  );
}

export function apiCreated<T>(data: T, init?: ResponseInit): NextResponse<ApiResponsePayload<unknown>> {
  return NextResponse.json(
    { data: serializeData(data) },
    {
      ...init,
      status: 201,
    }
  );
}

export function apiPaginated<T>(
  items: T[],
  page: number,
  pageSize: number,
  totalItems: number,
  init?: ResponseInit
): NextResponse<PaginatedResponsePayload<unknown>> {
  const safePageSize = pageSize > 0 ? pageSize : 20;
  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / safePageSize);
  return NextResponse.json(
    {
      data: serializeData(items) as unknown[],
      page,
      pageSize: safePageSize,
      totalItems,
      totalPages,
    },
    {
      ...init,
      status: init?.status ?? 200,
    }
  );
}

export function apiError(
  code: string,
  message: string,
  status: number,
  details?: ApiErrorDetail[],
  init?: ResponseInit
): NextResponse<ApiErrorPayload> {
  const body: ApiErrorPayload =
    details && details.length > 0 ? { code, message, details } : { code, message };
  return NextResponse.json(body, {
    ...init,
    status,
  });
}

export function zodErrorToDetails(error: ZodError): ApiErrorDetail[] {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join('.') : 'body',
    message: issue.message,
  }));
}

export function apiValidationError(
  error: ZodError,
  message = 'Isian belum lengkap atau format tidak sesuai.'
): NextResponse<ApiErrorPayload> {
  return apiError('VALIDATION_ERROR', message, 400, zodErrorToDetails(error));
}

export function handleApiError(error: unknown): NextResponse<ApiErrorPayload> {
  if (error instanceof AppError) {
    return apiError(error.code, error.message, error.status, error.details);
  }

  if (error instanceof ZodError) {
    return apiValidationError(error);
  }

  if (error instanceof SyntaxError) {
    return apiError('INVALID_JSON', 'Format isi permintaan (JSON) tidak valid.', 400);
  }

  console.error('[API_INTERNAL_ERROR]', error);
  return apiError(
    'INTERNAL_SERVER_ERROR',
    'Terjadi kesalahan pada server. Silakan coba beberapa saat lagi.',
    500
  );
}
