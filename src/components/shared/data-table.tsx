'use client';

import * as React from 'react';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Inbox,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

export interface StatusFilterOption {
  value: string;
  label: string;
}

export interface DataTableQueryState {
  page: number;
  pageSize: number;
  search: string;
  sort: string;
  status: string;
  dateFrom: string;
  dateTo: string;
}

export interface SortableColumnMeta {
  sortField?: string;
  align?: 'left' | 'right' | 'center';
}

export interface DataTableProps<TData> {
  columns: Array<ColumnDef<TData, unknown>>;
  data: TData[];
  totalItems: number;
  totalPages: number;
  query: DataTableQueryState;
  onQueryChange: (next: Partial<DataTableQueryState>) => void;
  isLoading?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
  searchPlaceholder?: string;
  statusOptions?: StatusFilterOption[];
  statusPlaceholder?: string;
  showDateFilter?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  toolbarExtra?: React.ReactNode;
}

function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getStartOfMonthIsoDate(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}-01`;
}

export function DataTable<TData>({
  columns,
  data,
  totalItems,
  totalPages,
  query,
  onQueryChange,
  isLoading = false,
  errorMessage = null,
  onRetry,
  searchPlaceholder = 'Cari kode, nama, atau keterangan...',
  statusOptions,
  statusPlaceholder = 'Semua Status',
  showDateFilter = true,
  emptyTitle = 'Belum ada data ditemukan',
  emptyDescription = 'Ubah kata kunci pencarian atau saringan periode untuk melihat data lainnya.',
  emptyAction,
  toolbarExtra,
}: DataTableProps<TData>) {
  const [searchInput, setSearchInput] = React.useState(query.search);

  React.useEffect(() => {
    setSearchInput(query.search);
  }, [query.search]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      if (searchInput !== query.search) {
        onQueryChange({ search: searchInput, page: 1 });
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [searchInput, query.search, onQueryChange]);

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
    pageCount: totalPages,
  });

  const [currentSortField, currentSortDir] = query.sort
    ? query.sort.split(':')
    : ['', ''];

  function toggleSort(sortField: string) {
    if (currentSortField !== sortField) {
      onQueryChange({ sort: `${sortField}:asc`, page: 1 });
    } else if (currentSortDir === 'asc') {
      onQueryChange({ sort: `${sortField}:desc`, page: 1 });
    } else {
      onQueryChange({ sort: '', page: 1 });
    }
  }

  const hasActiveFilters = Boolean(
    query.search || query.status || query.dateFrom || query.dateTo
  );

  function resetAllFilters() {
    setSearchInput('');
    onQueryChange({
      page: 1,
      search: '',
      status: '',
      dateFrom: '',
      dateTo: '',
    });
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06),0_1px_2px_rgba(15,23,42,0.04)]">
      {/* Filter & Search Toolbar */}
      <div className="space-y-3 border-b border-slate-200/80 bg-slate-50/50 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative w-full sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="pl-9"
              />
            </div>

            {statusOptions && statusOptions.length > 0 ? (
              <div className="w-full sm:w-52">
                <Select
                  value={query.status || '__ALL__'}
                  onValueChange={(val) =>
                    onQueryChange({
                      status: val === '__ALL__' ? '' : val,
                      page: 1,
                    })
                  }
                >
                  <SelectTrigger aria-label="Saring menurut status">
                    <SelectValue placeholder={statusPlaceholder} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__ALL__">{statusPlaceholder}</SelectItem>
                    {statusOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            {toolbarExtra}
          </div>

          {showDateFilter ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                <Calendar
                  className="h-3.5 w-3.5 shrink-0 text-slate-500"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <input
                  type="date"
                  aria-label="Dari tanggal"
                  value={query.dateFrom}
                  onChange={(e) =>
                    onQueryChange({ dateFrom: e.target.value, page: 1 })
                  }
                  className="min-h-[32px] bg-transparent font-mono text-xs text-slate-700 focus:outline-none"
                />
                <span className="text-xs text-slate-400">—</span>
                <input
                  type="date"
                  aria-label="Sampai tanggal"
                  value={query.dateTo}
                  onChange={(e) =>
                    onQueryChange({ dateTo: e.target.value, page: 1 })
                  }
                  className="min-h-[32px] bg-transparent font-mono text-xs text-slate-700 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const today = getLocalIsoDate(0);
                    onQueryChange({ dateFrom: today, dateTo: today, page: 1 });
                  }}
                  className="min-h-[34px] cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-sky-50 hover:text-sky-800"
                >
                  Hari Ini
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onQueryChange({
                      dateFrom: getLocalIsoDate(-7),
                      dateTo: getLocalIsoDate(0),
                      page: 1,
                    });
                  }}
                  className="min-h-[34px] cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-sky-50 hover:text-sky-800"
                >
                  7 Hari
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onQueryChange({
                      dateFrom: getStartOfMonthIsoDate(),
                      dateTo: getLocalIsoDate(0),
                      page: 1,
                    });
                  }}
                  className="min-h-[34px] cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-sky-50 hover:text-sky-800"
                >
                  Bulan Ini
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Active filter chips */}
        {hasActiveFilters ? (
          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
            <span className="font-medium text-slate-500">Saringan aktif:</span>
            {query.search ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 font-medium text-sky-800">
                Kata kunci: &ldquo;{query.search}&rdquo;
              </span>
            ) : null}
            {query.status ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 font-mono font-medium text-sky-800">
                Status: {query.status}
              </span>
            ) : null}
            {query.dateFrom || query.dateTo ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 font-mono font-medium text-sky-800">
                Periode: {query.dateFrom || '...'} s.d. {query.dateTo || '...'}
              </span>
            ) : null}
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 font-semibold text-rose-700 hover:bg-rose-50"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>Hapus saringan</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* Error Banner */}
      {errorMessage ? (
        <div className="flex flex-col items-start justify-between gap-3 border-b border-rose-200 bg-rose-50/90 px-4 py-3.5 text-sm text-rose-900 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <AlertCircle
              className="h-4 w-4 shrink-0 text-rose-700"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{errorMessage}</span>
          </div>
          {onRetry ? (
            <Button variant="outline" size="sm" onClick={onRetry}>
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Coba Lagi</span>
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* Table Surface */}
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id} className="hover:bg-transparent">
              {headerGroup.headers.map((header) => {
                const meta = (header.column.columnDef.meta ?? {}) as SortableColumnMeta;
                const sortField = meta.sortField;
                const isSorted = sortField && currentSortField === sortField;

                return (
                  <TableHead
                    key={header.id}
                    className={cn(
                      meta.align === 'right' && 'text-right',
                      meta.align === 'center' && 'text-center'
                    )}
                  >
                    {header.isPlaceholder ? null : sortField ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(sortField)}
                        className={cn(
                          'inline-flex cursor-pointer items-center gap-1.5 font-semibold uppercase tracking-wider text-slate-600 transition-colors hover:text-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600',
                          isSorted && 'text-sky-800'
                        )}
                      >
                        <span>
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                        </span>
                        {isSorted ? (
                          currentSortDir === 'asc' ? (
                            <ArrowUp className="h-3.5 w-3.5" strokeWidth={2} />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5" strokeWidth={2} />
                          )
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 opacity-50" strokeWidth={1.75} />
                        )}
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>

        <TableBody>
          {isLoading ? (
            Array.from({ length: 5 }).map((_, rowIdx) => (
              <TableRow key={`skeleton-${rowIdx}`}>
                {columns.map((_col, colIdx) => (
                  <TableCell key={`skeleton-${rowIdx}-${colIdx}`}>
                    <Skeleton className="h-4 w-full max-w-[180px]" />
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : table.getRowModel().rows.length > 0 ? (
            table.getRowModel().rows.map((row) => (
              <TableRow key={row.id}>
                {row.getVisibleCells().map((cell) => {
                  const meta = (cell.column.columnDef.meta ?? {}) as SortableColumnMeta;
                  return (
                    <TableCell
                      key={cell.id}
                      className={cn(
                        meta.align === 'right' && 'text-right',
                        meta.align === 'center' && 'text-center'
                      )}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))
          ) : (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={columns.length} className="py-12 text-center">
                <div className="mx-auto flex max-w-sm flex-col items-center justify-center space-y-2.5">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                    <Inbox className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                  <h3 className="font-heading text-base font-semibold text-slate-900">
                    {emptyTitle}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-500">
                    {emptyDescription}
                  </p>
                  {emptyAction ? <div className="pt-2">{emptyAction}</div> : null}
                </div>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {/* Pagination Footer */}
      <div className="flex flex-col gap-3 border-t border-slate-200/80 bg-slate-50/40 px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            Total{' '}
            <strong className="font-mono font-semibold text-slate-900">
              {totalItems}
            </strong>{' '}
            data
          </span>
          <div className="flex items-center gap-1.5">
            <span>Tampilkan:</span>
            <select
              aria-label="Jumlah baris per halaman"
              value={query.pageSize}
              onChange={(e) =>
                onQueryChange({
                  pageSize: Number.parseInt(e.target.value, 10) || 20,
                  page: 1,
                })
              }
              className="min-h-[32px] cursor-pointer rounded-md border border-slate-300 bg-white px-2 font-mono text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-600"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 sm:justify-end">
          <span className="font-mono">
            Hal. {totalPages === 0 ? 0 : query.page} / {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLoading || query.page <= 1}
              onClick={() => onQueryChange({ page: Math.max(1, query.page - 1) })}
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Sebelumnya</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLoading || totalPages === 0 || query.page >= totalPages}
              onClick={() => onQueryChange({ page: query.page + 1 })}
            >
              <span>Berikutnya</span>
              <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
