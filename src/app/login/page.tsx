import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Activity, Droplets, Layers, ShieldCheck } from 'lucide-react';
import { getServerSession } from '@/lib/auth';
import { LoginForm } from '@/components/auth/login-form';

export const metadata: Metadata = {
  title: 'Masuk Sistem',
};

export const dynamic = 'force-dynamic';

const TRUST_PILLARS = [
  {
    icon: Layers,
    title: '6 Area Layanan Terpadu',
    description:
      'Menyatukan layanan lumpur tinja L2T2/L2T3, limbah pihak ketiga, survei pelanggan, keluhan, aset SIMAS/SCADA, dan jaringan pipa-manhole.',
  },
  {
    icon: ShieldCheck,
    title: 'Keamanan RBAC & Audit Log Atomik',
    description:
      'Hak akses 7 peran diverifikasi di sisi server dengan penyamaran data pribadi pelanggan dan rekam jejak audit yang tidak dapat diubah.',
  },
  {
    icon: Activity,
    title: 'Pemantauan SCADA Read-Only & Peta GIS',
    description:
      'Integrasi bacaan operasional IPAL serta pemetaan jaringan air limbah tanpa risiko pengendalian pompa atau peralatan proses.',
  },
] as const;

export default async function LoginPage() {
  const session = await getServerSession();
  if (session) {
    redirect('/dashboard');
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9] lg:grid lg:grid-cols-12">
      {/* Desktop Split-Screen Editorial Hero Panel (Left 7 Columns) */}
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-[#081629] via-[#0B192C] to-[#0369A1] text-white lg:col-span-7 lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        {/* Subtle geometric contour & grid SVG backdrop */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.14]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern
              id="simpal-grid"
              width="44"
              height="44"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 44 0 L 0 0 0 44"
                fill="none"
                stroke="currentColor"
                strokeWidth="0.8"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#simpal-grid)" />
          <circle
            cx="85%"
            cy="18%"
            r="260"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          />
          <circle
            cx="85%"
            cy="18%"
            r="380"
            fill="none"
            stroke="currentColor"
            strokeWidth="0.9"
          />
          <circle
            cx="12%"
            cy="88%"
            r="240"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.1"
          />
        </svg>

        <div className="relative z-10 flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-400/20 text-sky-200 ring-1 ring-sky-300/30">
            <Droplets className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-300">
              Perumda Tirta Musi Palembang
            </p>
            <p className="font-heading text-base font-semibold text-white">
              Bagian Instalasi Pengolahan Air Limbah
            </p>
          </div>
        </div>

        <div className="relative z-10 my-10 max-w-xl space-y-8">
          <div className="space-y-4">
            <span className="inline-flex items-center rounded-full border border-sky-300/30 bg-sky-400/10 px-3 py-1 font-mono text-xs font-medium text-sky-200">
              SIMPAL COMMAND CENTER • SEI SELAYUR
            </span>
            <h1 className="font-heading text-3xl font-bold leading-tight tracking-tight text-white xl:text-4xl">
              Pusat Kendali Operasional & Layanan Air Limbah Terpadu
            </h1>
            <p className="text-base leading-relaxed text-slate-200/90">
              Satu platform internal terpusat untuk menggantikan pencatatan terpisah, menjaga kerahasiaan data pelanggan, dan menyajikan laporan operasional secara akurat.
            </p>
          </div>

          <div className="space-y-4">
            {TRUST_PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-xs"
                >
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-400/20 text-sky-200">
                    <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                  <div className="space-y-0.5">
                    <h2 className="font-heading text-sm font-semibold text-white">
                      {item.title}
                    </h2>
                    <p className="text-xs leading-relaxed text-slate-300">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/15 pt-6 text-xs text-slate-300">
          <span>Sistem Informasi IPAL Internal</span>
          <span className="font-mono">SQL SERVER • RBAC • PWA</span>
        </div>
      </section>

      {/* Right 5 Columns: Mobile Brand Banner + Crisp Login Form Surface */}
      <main className="flex min-h-screen flex-col justify-between lg:col-span-5 lg:justify-center lg:px-8 xl:px-12">
        {/* Mobile Brand Header Banner */}
        <div className="bg-gradient-to-r from-[#0B192C] via-[#132A46] to-[#0369A1] px-5 py-6 text-white lg:hidden">
          <div className="mx-auto flex max-w-md items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 text-sky-200 ring-1 ring-white/25">
              <Droplets className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-200">
                Perumda Tirta Musi Palembang
              </p>
              <h1 className="font-heading text-lg font-bold tracking-tight text-white">
                Sistem Informasi IPAL
              </h1>
            </div>
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8 sm:px-6 lg:px-0">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_4px_20px_rgba(15,23,42,0.06)] sm:p-8">
            <div className="mb-6 space-y-1.5">
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-sky-700">
                Autentikasi Petugas
              </p>
              <h2 className="font-heading text-2xl font-bold tracking-tight text-slate-900">
                Masuk ke Sistem
              </h2>
              <p className="text-sm text-slate-600">
                Gunakan akun perorangan yang telah didaftarkan oleh Admin Sistem.
              </p>
            </div>

            <LoginForm />
          </div>

          <div className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-slate-600">
            <ShieldCheck
              className="h-4 w-4 shrink-0 text-sky-700"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>
              Akses khusus petugas internal. Aktivitas masuk tercatat otomatis pada audit log.
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
