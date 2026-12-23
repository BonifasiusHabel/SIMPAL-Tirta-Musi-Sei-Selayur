import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

/* 5 kelompok warna status sesuai doc/DESIGN.md:
   - neutral: bg-slate-100 text-slate-700 border-slate-300
   - info: bg-sky-100 text-sky-800 border-sky-300
   - warning: bg-amber-100 text-amber-800 border-amber-300
   - success: bg-emerald-100 text-emerald-800 border-emerald-300
   - danger: bg-rose-100 text-rose-800 border-rose-300 */
const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors',
  {
    variants: {
      variant: {
        neutral: 'bg-slate-100 text-slate-700 border-slate-300',
        info: 'bg-sky-100 text-sky-800 border-sky-300',
        warning: 'bg-amber-100 text-amber-800 border-amber-300',
        success: 'bg-emerald-100 text-emerald-800 border-emerald-300',
        danger: 'bg-rose-100 text-rose-800 border-rose-300',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
