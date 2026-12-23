'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Bell,
  ClipboardCheck,
  Database,
  Droplets,
  Factory,
  FileSpreadsheet,
  HardDriveDownload,
  LayoutDashboard,
  Map,
  Menu,
  MessageSquareWarning,
  ScrollText,
  SlidersHorizontal,
  Truck,
  UserCog,
  Users,
  type LucideIcon,
} from 'lucide-react';
import {
  getMobileBottomNavForRole,
  getNavigationForRole,
  ROLE_LABELS,
  type AuthenticatedUser,
  type NavGroupKey,
  type NavItemConfig,
} from '@/lib/rbac';
import { StatusBadge } from '@/components/shared/status-badge';
import { AccountActions } from '@/components/auth/account-actions';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

const ICON_MAP: Record<NavItemConfig['iconName'], LucideIcon> = {
  LayoutDashboard,
  Users,
  Truck,
  Factory,
  ClipboardCheck,
  MessageSquareWarning,
  Activity,
  Map,
  FileSpreadsheet,
  UserCog,
  Database,
  SlidersHorizontal,
  ScrollText,
  HardDriveDownload,
};

const GROUP_LABELS: Record<NavGroupKey, string> = {
  UTAMA: 'Ringkasan Utama',
  OPERASIONAL: 'Layanan Operasional',
  PEMANTAUAN: 'Pemantauan & Laporan',
  ADMINISTRASI: 'Administrasi & Audit',
};

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? '').join('') || 'IP';
}

export interface AppShellProps {
  user: AuthenticatedUser;
  unreadNotificationCount: number;
  children: React.ReactNode;
}

export function AppShell({
  user,
  unreadNotificationCount,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [mobileDrawerOpen, setMobileDrawerOpen] = React.useState(false);

  const navItems = React.useMemo(
    () => getNavigationForRole(user.roleCode),
    [user.roleCode]
  );

  const mobileBottomItems = React.useMemo(
    () => getMobileBottomNavForRole(user.roleCode).slice(0, 4),
    [user.roleCode]
  );

  const groupedNav = React.useMemo(() => {
    const groups: Array<{ key: NavGroupKey; items: NavItemConfig[] }> = [];
    const order: NavGroupKey[] = [
      'UTAMA',
      'OPERASIONAL',
      'PEMANTAUAN',
      'ADMINISTRASI',
    ];
    for (const key of order) {
      const items = navItems.filter((item) => item.group === key);
      if (items.length > 0) {
        groups.push({ key, items });
      }
    }
    return groups;
  }, [navItems]);

  const activeNavItem = navItems.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );
  const roleLabel = ROLE_LABELS[user.roleCode] ?? user.roleCode;

  function isActivePath(href: string): boolean {
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  function renderSidebarNavigation(onNavigate?: () => void) {
    return (
      <div className="flex h-full flex-col bg-[#0B192C] text-slate-200">
        {/* Brand Header */}
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/30">
            <Droplets className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-heading text-sm font-bold tracking-tight text-white">
              SIMPAL Tirta Musi
            </p>
            <p className="truncate font-mono text-[11px] text-sky-300/90">
              IPAL SEI SELAYUR
            </p>
          </div>
        </div>

        {/* Grouped Role Navigation */}
        <nav
          aria-label="Navigasi utama"
          className="flex-1 space-y-6 overflow-y-auto px-3 py-5"
        >
          {groupedNav.map((group) => (
            <div key={group.key} className="space-y-1">
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {GROUP_LABELS[group.key]}
              </p>
              {group.items.map((item) => {
                const Icon = ICON_MAP[item.iconName];
                const active = isActivePath(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'group relative flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                      active
                        ? 'bg-[#132A46] text-white shadow-xs ring-1 ring-sky-400/25'
                        : 'text-slate-300 hover:bg-[#132A46]/70 hover:text-white'
                    )}
                  >
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-sky-400"
                      />
                    ) : null}
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0 transition-colors',
                        active
                          ? 'text-sky-300'
                          : 'text-slate-400 group-hover:text-sky-300'
                      )}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* User Footer */}
        <div className="border-t border-white/10 bg-[#081322] p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 font-heading text-xs font-bold text-sky-200 ring-1 ring-sky-400/30">
              {getInitials(user.fullName)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">
                {user.fullName}
              </p>
              <p className="truncate font-mono text-[11px] text-slate-400">
                @{user.username} • {user.roleCode}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9]">
      {/* Fixed Dark-Navy Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-64 lg:flex-col">
        {renderSidebarNavigation()}
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/90 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            {/* Mobile Slide-Over Drawer Trigger */}
            <Sheet open={mobileDrawerOpen} onOpenChange={setMobileDrawerOpen}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  aria-label="Buka menu navigasi"
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 lg:hidden"
                >
                  <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </SheetTrigger>
              <SheetContent
                side="left"
                className="w-72 border-r-slate-800 bg-[#0B192C] p-0 text-white"
              >
                <SheetHeader className="sr-only">
                  <SheetTitle>Menu Navigasi SIMPAL</SheetTitle>
                  <SheetDescription>
                    Daftar menu sesuai hak akses peran pengguna.
                  </SheetDescription>
                </SheetHeader>
                {renderSidebarNavigation(() => setMobileDrawerOpen(false))}
              </SheetContent>
            </Sheet>

            <div className="flex items-center gap-2 text-sm">
              <span className="hidden font-medium text-slate-500 sm:inline">
                SIMPAL
              </span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <span className="font-heading font-semibold text-slate-900">
                {activeNavItem?.label ?? 'Ruang Kerja'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Notification Bell */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Pemberitahuan dalam aplikasi"
                  className="relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                >
                  <Bell className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  {unreadNotificationCount > 0 ? (
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 font-mono text-[10px] font-bold text-white">
                      {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                    </span>
                  ) : null}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-72">
                <DropdownMenuLabel>Pemberitahuan Aplikasi</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <div className="px-3 py-4 text-center text-xs text-slate-500">
                  {unreadNotificationCount > 0
                    ? `Anda memiliki ${unreadNotificationCount} pemberitahuan belum dibaca.`
                    : 'Belum ada pemberitahuan baru saat ini.'}
                </div>
              </DropdownMenuContent>
            </DropdownMenu>

            <div className="hidden items-center gap-2 md:flex">
              <StatusBadge
                status="INFO"
                label={roleLabel}
                variantOverride="info"
                showDot={false}
              />
            </div>

            <AccountActions />
          </div>
        </header>

        {/* Workspace Canvas */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (<1024px) */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-2 py-1 backdrop-blur lg:hidden"
      >
        <div className="mx-auto flex max-w-md items-center justify-around">
          {mobileBottomItems.map((item) => {
            const Icon = ICON_MAP[item.iconName];
            const active = isActivePath(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-[48px] min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors',
                  active
                    ? 'text-sky-700'
                    : 'text-slate-500 hover:text-slate-900'
                )}
              >
                <Icon
                  className={cn('h-5 w-5', active && 'text-sky-700')}
                  strokeWidth={active ? 2 : 1.75}
                  aria-hidden="true"
                />
                <span className="truncate">{item.shortLabel}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Menu lainnya"
            className="flex min-h-[48px] min-w-[56px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-slate-900"
          >
            <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            <span>Menu</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
