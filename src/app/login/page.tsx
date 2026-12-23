import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Droplets, ShieldCheck } from 'lucide-react';
import { getServerSession } from '@/lib/auth';
import { LoginForm } from '@/components/auth/login-form';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export const metadata: Metadata = {
  title: 'Masuk Sistem',
};

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const session = await getServerSession();
  if (session) {
    redirect('/dashboard');
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-700 text-white shadow-sm">
            <Droplets className="h-8 w-8" aria-hidden="true" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-800">
            Perumda Tirta Musi Palembang
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">
            Sistem Informasi IPAL
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Bagian Instalasi Pengolahan Air Limbah
          </p>
        </div>

        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader className="space-y-1 pb-4">
            <CardTitle className="text-xl font-semibold text-slate-900">
              Masuk ke Akun Petugas
            </CardTitle>
            <CardDescription className="text-sm text-slate-600">
              Gunakan nama pengguna dan kata sandi perorangan yang terdaftar.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm />
          </CardContent>
        </Card>

        <div className="flex items-center justify-center gap-2 text-center text-xs text-slate-600">
          <ShieldCheck className="h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
          <span>Aplikasi internal petugas berakun. Seluruh aktivitas masuk tercatat pada audit log.</span>
        </div>
      </div>
    </main>
  );
}
