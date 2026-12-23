import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Droplets, Shield } from 'lucide-react';
import { getServerSession } from '@/lib/auth';
import { ROLE_LABELS } from '@/lib/rbac';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { AccountActions } from '@/components/auth/account-actions';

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

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-700 text-white">
              <Droplets className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Sistem Informasi IPAL
              </p>
              <p className="text-xs text-slate-600">
                Perumda Tirta Musi Palembang
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="text-right">
              <p className="text-sm font-medium text-slate-900">{user.fullName}</p>
              <div className="flex items-center justify-end gap-1.5">
                <span className="text-xs text-slate-600">@{user.username}</span>
                <Badge variant="info">{roleLabel}</Badge>
              </div>
            </div>
            <AccountActions />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold text-slate-900">
            Dashboard Operasional
          </h1>
          <p className="text-sm text-slate-600">
            Selamat datang, {user.fullName}. Anda masuk dengan peran{' '}
            <span className="font-medium text-slate-800">{roleLabel}</span>.
          </p>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Shield className="h-5 w-5 text-sky-700" aria-hidden="true" />
                <span>Status Fondasi Sistem (Fase 0A)</span>
              </CardTitle>
              <Badge variant="success">AKTIF</Badge>
            </div>
            <CardDescription>
              Autentikasi perorangan, sesi server terproteksi, pencatatan audit log, dan pergantian kata sandi mandiri telah aktif.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm text-slate-700 sm:grid-cols-3">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-600">Nama Pengguna</p>
              <p className="mt-1 font-semibold text-slate-900">{user.username}</p>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-600">Peran Hak Akses</p>
              <p className="mt-1 font-semibold text-slate-900">
                {roleLabel} ({user.roleCode})
              </p>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-600">Konfigurasi Operasional</p>
              <div className="mt-1">
                <Badge variant="warning">MENUNGGU_VALIDASI</Badge>
              </div>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
