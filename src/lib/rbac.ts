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

export type NavGroupKey = 'UTAMA' | 'OPERASIONAL' | 'PEMANTAUAN' | 'ADMINISTRASI';

export interface NavItemConfig {
  href: string;
  label: string;
  shortLabel: string;
  iconName:
    | 'LayoutDashboard'
    | 'Users'
    | 'Truck'
    | 'Factory'
    | 'ClipboardCheck'
    | 'MessageSquareWarning'
    | 'Activity'
    | 'Map'
    | 'FileSpreadsheet'
    | 'UserCog'
    | 'Database'
    | 'SlidersHorizontal'
    | 'ScrollText'
    | 'HardDriveDownload';
  group: NavGroupKey;
  allowedRoles: readonly RoleCode[];
  availableInCurrentPhase: boolean;
  mobilePriorityFor?: readonly RoleCode[];
}

/**
 * Matriks navigasi & akses halaman sesuai Bab 4 SRS v0.2 dan doc/DESIGN.md.
 * Menu yang tersedia aktif pada Fase 0A/0B memiliki availableInCurrentPhase = true;
 * modul Fase 1–6 telah dipetakan hak aksesnya secara terpusat.
 */
export const NAV_ITEMS: readonly NavItemConfig[] = [
  {
    href: '/dashboard',
    label: 'Dashboard',
    shortLabel: 'Dashboard',
    iconName: 'LayoutDashboard',
    group: 'UTAMA',
    allowedRoles: ROLE_CODES,
    availableInCurrentPhase: true,
  },
  {
    href: '/pelanggan',
    label: 'Data Pelanggan',
    shortLabel: 'Pelanggan',
    iconName: 'Users',
    group: 'OPERASIONAL',
    allowedRoles: ['ADMIN', 'OPERATOR', 'PETUGAS_L2T', 'SURVEYOR', 'CS', 'PENGAWAS', 'PIMPINAN'],
    availableInCurrentPhase: false,
  },
  {
    href: '/layanan-lumpur-tinja',
    label: 'Layanan Lumpur Tinja',
    shortLabel: 'Tugas L2T',
    iconName: 'Truck',
    group: 'OPERASIONAL',
    allowedRoles: ['ADMIN', 'OPERATOR', 'PETUGAS_L2T', 'CS', 'PENGAWAS', 'PIMPINAN'],
    availableInCurrentPhase: false,
    mobilePriorityFor: ['PETUGAS_L2T'],
  },
  {
    href: '/limbah-pihak-ketiga',
    label: 'Limbah Pihak Ketiga',
    shortLabel: 'Limbah PTK',
    iconName: 'Factory',
    group: 'OPERASIONAL',
    allowedRoles: ['ADMIN', 'OPERATOR', 'CS', 'PENGAWAS', 'PIMPINAN'],
    availableInCurrentPhase: false,
  },
  {
    href: '/survei',
    label: 'Survei Pelanggan',
    shortLabel: 'Survei',
    iconName: 'ClipboardCheck',
    group: 'OPERASIONAL',
    allowedRoles: ['ADMIN', 'OPERATOR', 'SURVEYOR', 'CS', 'PENGAWAS', 'PIMPINAN'],
    availableInCurrentPhase: false,
    mobilePriorityFor: ['SURVEYOR'],
  },
  {
    href: '/keluhan',
    label: 'Keluhan Pelanggan',
    shortLabel: 'Keluhan',
    iconName: 'MessageSquareWarning',
    group: 'OPERASIONAL',
    allowedRoles: ['ADMIN', 'OPERATOR', 'PETUGAS_L2T', 'CS', 'PENGAWAS', 'PIMPINAN'],
    availableInCurrentPhase: false,
    mobilePriorityFor: ['PETUGAS_L2T', 'CS'],
  },
  {
    href: '/aset-scada',
    label: 'Aset & SCADA',
    shortLabel: 'SCADA',
    iconName: 'Activity',
    group: 'PEMANTAUAN',
    allowedRoles: ['ADMIN', 'OPERATOR', 'PENGAWAS', 'PIMPINAN'],
    availableInCurrentPhase: false,
  },
  {
    href: '/peta',
    label: 'Peta Pipa & Manhole',
    shortLabel: 'Peta GIS',
    iconName: 'Map',
    group: 'PEMANTAUAN',
    allowedRoles: ROLE_CODES,
    availableInCurrentPhase: false,
  },
  {
    href: '/laporan',
    label: 'Laporan & Ekspor',
    shortLabel: 'Laporan',
    iconName: 'FileSpreadsheet',
    group: 'PEMANTAUAN',
    allowedRoles: ['ADMIN', 'OPERATOR', 'CS', 'PENGAWAS', 'PIMPINAN'],
    availableInCurrentPhase: false,
  },
  {
    href: '/pengguna',
    label: 'Manajemen Pengguna',
    shortLabel: 'Pengguna',
    iconName: 'UserCog',
    group: 'ADMINISTRASI',
    allowedRoles: ['ADMIN'],
    availableInCurrentPhase: true,
  },
  {
    href: '/referensi',
    label: 'Data Referensi',
    shortLabel: 'Referensi',
    iconName: 'Database',
    group: 'ADMINISTRASI',
    allowedRoles: ['ADMIN'],
    availableInCurrentPhase: true,
  },
  {
    href: '/pengaturan',
    label: 'Pengaturan Sistem',
    shortLabel: 'Pengaturan',
    iconName: 'SlidersHorizontal',
    group: 'ADMINISTRASI',
    allowedRoles: ['ADMIN'],
    availableInCurrentPhase: true,
  },
  {
    href: '/audit-log',
    label: 'Audit Log',
    shortLabel: 'Audit Log',
    iconName: 'ScrollText',
    group: 'ADMINISTRASI',
    allowedRoles: ['ADMIN', 'PENGAWAS'],
    availableInCurrentPhase: true,
  },
  {
    href: '/cadangan',
    label: 'Pencadangan Data',
    shortLabel: 'Cadangan',
    iconName: 'HardDriveDownload',
    group: 'ADMINISTRASI',
    allowedRoles: ['ADMIN'],
    availableInCurrentPhase: false,
  },
] as const;

export function getNavigationForRole(
  roleCode: RoleCode,
  options?: { includeUpcomingPhases?: boolean }
): NavItemConfig[] {
  const includeUpcoming = options?.includeUpcomingPhases ?? false;
  return NAV_ITEMS.filter(
    (item) =>
      item.allowedRoles.includes(roleCode) &&
      (includeUpcoming || item.availableInCurrentPhase)
  );
}

export function getMobileBottomNavForRole(roleCode: RoleCode): NavItemConfig[] {
  const allowed = getNavigationForRole(roleCode);
  const sorted = [...allowed].sort((a, b) => {
    const aPrio = a.mobilePriorityFor?.includes(roleCode) ? 1 : 0;
    const bPrio = b.mobilePriorityFor?.includes(roleCode) ? 1 : 0;
    return bPrio - aPrio;
  });
  return sorted.slice(0, 5);
}

export function canAccessPath(roleCode: RoleCode, pathname: string): boolean {
  const cleanPath = pathname.split('?')[0] || '/';
  const matched = NAV_ITEMS.find(
    (item) =>
      cleanPath === item.href || cleanPath.startsWith(`${item.href}/`)
  );
  if (!matched) {
    return true;
  }
  return matched.allowedRoles.includes(roleCode);
}

export function assertPathAccess(
  user: AuthenticatedUser | null,
  pathname: string
): AuthenticatedUser {
  if (!user) {
    throw new AppError(
      'UNAUTHORIZED',
      'Sesi tidak ditemukan atau telah berakhir. Silakan masuk kembali.',
      401
    );
  }
  if (!canAccessPath(user.roleCode, pathname)) {
    throw new AppError(
      'FORBIDDEN',
      `Peran ${user.roleCode} tidak memiliki hak akses ke halaman ${pathname}.`,
      403
    );
  }
  return user;
}

/* Matriks RBAC berkas lampiran (attachments) sesuai Bab 4 SRS v0.2 */
export const ATTACHMENT_ENTITY_TYPES = [
  'SURVEY',
  'SCHEDULE',
  'COMPLAINT',
  'MANHOLE',
  'ASSET',
  'DISPOSAL',
] as const;

export type AttachmentEntityType = (typeof ATTACHMENT_ENTITY_TYPES)[number];

const ATTACHMENT_UPLOAD_ROLES: Record<AttachmentEntityType, readonly RoleCode[]> = {
  SURVEY: ['ADMIN', 'SURVEYOR', 'PENGAWAS'],
  SCHEDULE: ['ADMIN', 'PETUGAS_L2T', 'PENGAWAS', 'CS'],
  COMPLAINT: ['ADMIN', 'CS', 'PETUGAS_L2T', 'PENGAWAS'],
  MANHOLE: ['ADMIN', 'OPERATOR', 'PENGAWAS', 'PETUGAS_L2T'],
  ASSET: ['ADMIN', 'OPERATOR', 'PENGAWAS'],
  DISPOSAL: ['ADMIN', 'OPERATOR', 'PENGAWAS'],
};

const ATTACHMENT_VIEW_ROLES: Record<AttachmentEntityType, readonly RoleCode[]> = {
  SURVEY: ['ADMIN', 'OPERATOR', 'SURVEYOR', 'CS', 'PENGAWAS', 'PIMPINAN'],
  SCHEDULE: ['ADMIN', 'OPERATOR', 'PETUGAS_L2T', 'CS', 'PENGAWAS', 'PIMPINAN'],
  COMPLAINT: ['ADMIN', 'OPERATOR', 'PETUGAS_L2T', 'CS', 'PENGAWAS', 'PIMPINAN'],
  MANHOLE: ROLE_CODES,
  ASSET: ['ADMIN', 'OPERATOR', 'PENGAWAS', 'PIMPINAN'],
  DISPOSAL: ['ADMIN', 'OPERATOR', 'CS', 'PENGAWAS', 'PIMPINAN'],
};

export function canUploadAttachmentForEntity(
  roleCode: RoleCode,
  entityType: AttachmentEntityType
): boolean {
  return ATTACHMENT_UPLOAD_ROLES[entityType].includes(roleCode);
}

export function canViewAttachmentForEntity(
  roleCode: RoleCode,
  entityType: AttachmentEntityType
): boolean {
  return ATTACHMENT_VIEW_ROLES[entityType].includes(roleCode);
}
