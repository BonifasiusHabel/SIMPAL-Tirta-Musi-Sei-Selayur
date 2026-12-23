import type { RoleCode } from '@/lib/rbac';

const FULL_PII_ROLES: readonly RoleCode[] = ['ADMIN', 'CS', 'PENGAWAS'];
const TASK_SCOPED_PII_ROLES: readonly RoleCode[] = ['PETUGAS_L2T', 'SURVEYOR'];

export interface PiiAccessOptions {
  /**
   * Bernilai true apabila data berkaitan langsung dengan tugas yang ditugaskan kepada PETUGAS_L2T / SURVEYOR.
   */
  isAssignedTask?: boolean;
}

/**
 * Menentukan apakah suatu peran berhak melihat NIK, nomor telepon, dan alamat rinci secara utuh.
 * Sesuai NFR-03 & doc/TASKS.md:
 * - ADMIN, CS, PENGAWAS: berhak penuh.
 * - PETUGAS_L2T, SURVEYOR: hanya pada tugas miliknya (isAssignedTask = true).
 * - OPERATOR, PIMPINAN: selalu tersamar.
 */
export function canViewFullPii(roleCode: RoleCode, options?: PiiAccessOptions): boolean {
  if (FULL_PII_ROLES.includes(roleCode)) {
    return true;
  }

  if (TASK_SCOPED_PII_ROLES.includes(roleCode) && options?.isAssignedTask === true) {
    return true;
  }

  return false;
}

/**
 * Menyamarkan NIK / nomor identitas menjadi pola seperti `3201********0001`.
 */
export function maskIdentityNumber(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return '';
  }
  if (trimmed.length <= 4) {
    return '*'.repeat(trimmed.length);
  }
  if (trimmed.length <= 8) {
    return `${trimmed.slice(0, 2)}${'*'.repeat(trimmed.length - 4)}${trimmed.slice(-2)}`;
  }
  const prefix = trimmed.slice(0, 4);
  const suffix = trimmed.slice(-4);
  const hiddenCount = Math.max(4, trimmed.length - 8);
  return `${prefix}${'*'.repeat(hiddenCount)}${suffix}`;
}

/**
 * Menyamarkan nomor telepon menjadi pola seperti `08**-****-0001`.
 */
export function maskPhoneNumber(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return '';
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 6) {
    return `${trimmed.slice(0, 2)}****`;
  }
  const prefix = digits.slice(0, 2);
  const suffix = digits.slice(-4);
  return `${prefix}**-****-${suffix}`;
}

/**
 * Menyamarkan nomor rumah, blok, RT/RW, dan rincian spesifik pada alamat pelanggan.
 */
export function maskAddress(value: string | null | undefined): string {
  if (!value) {
    return '';
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return '';
  }

  const commaParts = trimmed.split(',');
  const areaPart =
    commaParts.length > 1 ? commaParts.slice(1).join(',').trim() : '';
  const streetPart = commaParts[0].trim();

  const maskedStreet = streetPart
    .replace(/\b(No\.?|Nomor|Blok|RT\.?|RW\.?|Kav\.?)\s*[A-Za-z0-9/-]+/gi, '$1 ***')
    .replace(/\d+/g, '***');

  const baseMasked =
    maskedStreet !== streetPart
      ? maskedStreet
      : `${streetPart.slice(0, Math.min(10, Math.ceil(streetPart.length / 2)))} ***`;

  return areaPart ? `${baseMasked}, ${areaPart}` : baseMasked;
}

export interface CustomerPiiShape {
  identityNumber?: string | null;
  phoneNumber?: string | null;
  address?: string | null;
}

export function applyPiiMasking<T extends CustomerPiiShape>(
  record: T,
  roleCode: RoleCode,
  options?: PiiAccessOptions
): T {
  if (canViewFullPii(roleCode, options)) {
    return record;
  }

  const cloned = { ...record };

  if ('identityNumber' in cloned) {
    cloned.identityNumber = maskIdentityNumber(cloned.identityNumber);
  }

  if ('phoneNumber' in cloned) {
    cloned.phoneNumber = maskPhoneNumber(cloned.phoneNumber);
  }

  if ('address' in cloned && typeof cloned.address === 'string') {
    cloned.address = maskAddress(cloned.address);
  }

  return cloned;
}
