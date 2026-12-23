import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ArrowRight,
  Database,
  MapPin,
  ScrollText,
  ShieldCheck,
  Truck,
  UserCog,
} from 'lucide-react';
import { getServerSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getNavigationForRole, ROLE_LABELS } from '@/lib/rbac';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = {
  title: 'Dashboard Operasional',
};

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  const { user } = session;
  const roleLabel = ROLE_LABELS[user.roleCode] ?? user.roleCode;
  const availableModules = getNavigationForRole(user.roleCode).filter(
    (m) => m.href !== '/dashboard'
  );

  const [activeServiceAreas, activeFleets, activeUsersCount, totalAuditCount] =
    await Promise.all([
      prisma.serviceAreas.count({ where: { isActive: true } }),
      prisma.vehicleFleets.count({ where: { isActive: true, status: 'AKTIF' } }),
      user.roleCode === 'ADMIN'
        ? prisma.users.count({ where: { isActive: true } })
        : Promise.resolve(0),
      user.roleCode === 'ADMIN' || user.roleCode === 'PENGAWAS'
        ? prisma.auditLogs.count()
        : Promise.resolve(0),
    ]);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'SIMPAL' }, { label: 'Dashboard Operasional' }]}
        title="Dashboard Operasional"
        description={`Selamat datang, ${user.fullName}. Anda masuk sebagai ${roleLabel}.`}
        badge={<StatusBadge status="AKTIF" label={`PERAN: ${user.roleCode}`} mono />}
      />

      {/* KPI Strip — nilai murni dari query basis data SQL Server */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Wilayah Layanan Aktif"
          value={activeServiceAreas}
          subtitle="Data referensi wilayah IPAL"
          icon={MapPin}
          tone="primary"
        />
        <StatCard
          label="Armada Penyedotan Siap"
          value={activeFleets}
          subtitle="Armada berstatus AKTIF"
          icon={Truck}
          tone="teal"
        />
        {user.roleCode === 'ADMIN' ? (
          <StatCard
            label="Akun Petugas Aktif"
            value={activeUsersCount}
            subtitle="Terdaftar di manajemen pengguna"
            icon={UserCog}
            tone="primary"
          />
        ) : (
          <StatCard
            label="Status Sesi Akun"
            value="AKTIF"
            subtitle={`Masuk sebagai @${user.username}`}
            icon={ShieldCheck}
            tone="teal"
          />
        )}
        {user.roleCode === 'ADMIN' || user.roleCode === 'PENGAWAS' ? (
          <StatCard
            label="Rekaman Audit Log"
            value={totalAuditCount}
            subtitle="Jejak aktivitas sistem terpusat"
            icon={ScrollText}
            tone="amber"
          />
        ) : (
          <StatCard
            label="Konfigurasi Operasional"
            value="VALIDASI"
            subtitle="Menunggu pengesahan dokumen resmi"
            icon={Database}
            tone="amber"
            badge={<StatusBadge status="MENUNGGU_VALIDASI" />}
          />
        )}
      </div>

      {/* Role Quick Navigation & Foundation Status */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Modul Aktif Sesuai Hak Akses Anda</CardTitle>
            <CardDescription>
              Menu dan fungsi di bawah ini difilter otomatis di sisi server berdasarkan peran{' '}
              <strong>{roleLabel}</strong>.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {availableModules.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {availableModules.map((mod) => (
                  <Link
                    key={mod.href}
                    href={mod.href}
                    className="group flex items-center justify-between rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 transition-all hover:border-sky-300 hover:bg-white hover:shadow-xs"
                  >
                    <div>
                      <p className="font-heading text-sm font-semibold text-slate-900 group-hover:text-sky-800">
                        {mod.label}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-slate-500">
                        {mod.href}
                      </p>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-sky-700"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 text-sm text-slate-600">
                <p className="font-medium text-slate-900">
                  Fondasi Keamanan & RBAC Aktif
                </p>
                <p className="mt-1 text-xs leading-relaxed">
                  Metrik operasional pelanggan, layanan lumpur tinja L2T2/L2T3, limbah pihak ketiga, survei, keluhan, dan SCADA akan tampil pada area ini secara bertahap mulai Fase 1 hingga Fase 5A.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Status Parameter Operasional</CardTitle>
              <StatusBadge status="MENUNGGU_VALIDASI" />
            </div>
            <CardDescription>
              Nilai tarif, pajak, SLA keluhan, periode berkala L2T, dan ambang SCADA tidak dikarang sebelum dokumen resmi diterima.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs text-slate-600">
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <span>Tarif & Pajak Limbah PTK</span>
              <StatusBadge status="MENUNGGU_VALIDASI" />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <span>Periode Berkala L2T2 / L2T3</span>
              <StatusBadge status="MENUNGGU_VALIDASI" />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <span>Batas Waktu SLA Keluhan</span>
              <StatusBadge status="MENUNGGU_VALIDASI" />
            </div>
            {user.roleCode === 'ADMIN' ? (
              <div className="pt-1">
                <Button asChild variant="outline" size="sm" className="w-full">
                  <Link href="/pengaturan">Buka Pengaturan Sistem</Link>
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
