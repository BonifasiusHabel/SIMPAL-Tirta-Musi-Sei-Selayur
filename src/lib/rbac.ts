import { AppError } from '@/lib/api-response';

export const ROLE_CODES = [
  'ADMIN',
  'OPERATOR',
  'PETUGAS_L2T',
  'SURVEYOR',
  'CS',
  'PENGAWAS',
  'PIMPINAN',
] as const;

export type RoleCode = (typeof ROLE_CODES)[number];

export const ROLE_LABELS: Record<RoleCode, string> = {
  ADMIN: 'Admin Sistem',
  OPERATOR: 'Operator IPAL',
  PETUGAS_L2T: 'Petugas Layanan Lumpur Tinja',
  SURVEYOR: 'Surveyor',
  CS: 'Customer Service',
  PENGAWAS: 'Pengawas',
  PIMPINAN: 'Pimpinan',
};

export interface AuthenticatedUser {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  roleCode: RoleCode;
  isActive: boolean;
  lastLoginAt: Date | null;
}

export function isValidRoleCode(value: string): value is RoleCode {
  return (ROLE_CODES as readonly string[]).includes(value);
}

export function hasRole(userRole: string, allowedRoles: readonly RoleCode[]): boolean {
  return isValidRoleCode(userRole) && allowedRoles.includes(userRole);
}

/**
 * Memeriksa apakah pengguna sudah terautentikasi (401) dan memiliki salah satu peran yang diizinkan (403).
 */
export function assertRole(
  user: AuthenticatedUser | null,
  allowedRoles: readonly RoleCode[]
): AuthenticatedUser {
  if (!user) {
    throw new AppError(
      'UNAUTHORIZED',
      'Sesi tidak ditemukan atau telah berakhir. Silakan masuk kembali.',
      401
    );
  }

  if (!hasRole(user.roleCode, allowedRoles)) {
    throw new AppError(
      'FORBIDDEN',
      'Anda tidak memiliki hak akses untuk menjalankan fungsi ini.',
      403
    );
  }

  return user;
}
