import * as React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export type StatCardTone = 'primary' | 'teal' | 'amber' | 'rose' | 'slate';

const TONE_ICON_STYLES: Record<StatCardTone, string> = {
  primary: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200/70',
  teal: 'bg-teal-50 text-teal-700 ring-1 ring-teal-200/70',
  amber: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/70',
  rose: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/70',
  slate: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200/80',
};

const TONE_BAR_STYLES: Record<StatCardTone, string> = {
  primary: 'bg-sky-600',
  teal: 'bg-teal-600',
  amber: 'bg-amber-500',
  rose: 'bg-rose-600',
  slate: 'bg-slate-400',
};

export interface StatCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  tone?: StatCardTone;
  badge?: React.ReactNode;
  isLoading?: boolean;
  className?: string;
}

export function StatCard({
  label,
  value,
  subtitle,
  icon: Icon,
  tone = 'primary',
  badge,
  isLoading = false,
  className,
}: StatCardProps) {
  return (
    <Card className={cn('relative overflow-hidden', className)}>
      <div
        aria-hidden="true"
        className={cn('h-1 w-full', TONE_BAR_STYLES[tone])}
      />
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {label}
            </p>
            {isLoading ? (
              <Skeleton className="mt-1 h-9 w-24" />
            ) : (
              <p className="font-mono text-3xl font-bold tracking-tight tabular-nums text-slate-900">
                {value}
              </p>
            )}
          </div>
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
              TONE_ICON_STYLES[tone]
            )}
          >
            <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </div>
        </div>

        {subtitle || badge ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            {subtitle ? <span>{subtitle}</span> : <span />}
            {badge}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
