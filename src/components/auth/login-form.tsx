'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

interface ApiErrorResponse {
  code?: string;
  message?: string;
  details?: Array<{ field: string; message: string }>;
}

export function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorCode, setErrorCode] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorCode(null);
    setErrorMessage(null);

    const nextFieldErrors: Record<string, string> = {};
    if (!username.trim()) {
      nextFieldErrors.username = 'Nama pengguna wajib diisi.';
    }
    if (!password) {
      nextFieldErrors.password = 'Kata sandi wajib diisi.';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setErrorCode('VALIDATION_ERROR');
      setErrorMessage('Mohon lengkapi kolom yang wajib diisi.');
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as ApiErrorResponse;
        setErrorCode(payload.code ?? 'LOGIN_FAILED');
        setErrorMessage(
          payload.message ?? 'Gagal masuk ke sistem. Periksa kembali nama pengguna dan kata sandi.'
        );

        if (Array.isArray(payload.details)) {
          const mapped: Record<string, string> = {};
          for (const item of payload.details) {
            if (item.field && item.message) {
              mapped[item.field] = item.message;
            }
          }
          setFieldErrors(mapped);
        }
        return;
      }

      router.replace('/dashboard');
      router.refresh();
    } catch {
      setErrorCode('NETWORK_ERROR');
      setErrorMessage(
        'Tidak dapat terhubung ke server. Periksa koneksi jaringan Anda lalu coba lagi.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const isLocked = errorCode === 'ACCOUNT_LOCKED';

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {errorMessage ? (
        <Alert variant={isLocked ? 'warning' : 'destructive'}>
          <div className="flex items-start gap-2.5">
            {isLocked ? (
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
            )}
            <div className="space-y-1">
              <AlertTitle>
                {isLocked
                  ? 'Akun Terkunci Sementara'
                  : errorCode === 'ACCOUNT_INACTIVE'
                    ? 'Akun Tidak Aktif'
                    : 'Gagal Masuk'}
              </AlertTitle>
              <AlertDescription>{errorMessage}</AlertDescription>
            </div>
          </div>
        </Alert>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="username">Nama Pengguna</Label>
        <Input
          id="username"
          name="username"
          type="text"
          autoComplete="username"
          placeholder="Contoh: admin.contoh"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          disabled={isSubmitting}
          aria-invalid={Boolean(fieldErrors.username)}
          aria-describedby={fieldErrors.username ? 'username-error' : undefined}
        />
        {fieldErrors.username ? (
          <p id="username-error" className="text-xs font-medium text-rose-700">
            {fieldErrors.username}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="password">Kata Sandi</Label>
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Masukkan kata sandi"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={isSubmitting}
            className="pr-12"
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={fieldErrors.password ? 'password-error' : undefined}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
            className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
        {fieldErrors.password ? (
          <p id="password-error" className="text-xs font-medium text-rose-700">
            {fieldErrors.password}
          </p>
        ) : null}
      </div>

      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Memverifikasi Akun...</span>
          </>
        ) : (
          <span>Masuk</span>
        )}
      </Button>
    </form>
  );
}
