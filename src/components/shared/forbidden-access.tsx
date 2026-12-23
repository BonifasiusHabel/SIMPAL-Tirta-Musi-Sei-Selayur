import Link from 'next/link';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ROLE_LABELS, type RoleCode } from '@/lib/rbac';

export interface ForbiddenAccessProps {
  currentRole: RoleCode;
  requiredRoles: readonly RoleCode[];
  resourceName: string;
}

export function ForbiddenAccess({
  currentRole,
  requiredRoles,
  resourceName,
}: ForbiddenAccessProps) {
  const currentLabel = ROLE_LABELS[currentRole] ?? currentRole;
  const requiredLabel = requiredRoles
    .map((r) => ROLE_LABELS[r] ?? r)
    .join(' / ');

  return (
    <div className="mx-auto max-w-xl py-12">
      <Card className="border-rose-200 bg-white">
        <CardContent className="flex flex-col items-center p-8 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-700 ring-1 ring-rose-200">
            <ShieldAlert className="h-7 w-7" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <span className="rounded-full border border-rose-200 bg-rose-50 px-3 py-0.5 font-mono text-xs font-semibold text-rose-800">
            HTTP 403 • AKSES DITOLAK
          </span>
          <h1 className="mt-3 font-heading text-xl font-bold text-slate-900">
            Anda Tidak Memiliki Hak Akses
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Halaman <strong>{resourceName}</strong> hanya dapat diakses oleh peran{' '}
            <strong>{requiredLabel}</strong>. Saat ini Anda masuk sebagai{' '}
            <strong>{currentLabel}</strong>.
          </p>
          <div className="mt-6">
            <Button asChild variant="default">
              <Link href="/dashboard">
                <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Kembali ke Dashboard</span>
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
