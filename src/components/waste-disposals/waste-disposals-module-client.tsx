'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import {
  AlertTriangle,
  Ban,
  BarChart3,
  Building2,
  Calendar,
  Coins,
  Droplets,
  Eye,
  Factory,
  FileCheck2,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { hasRole, type AuthenticatedUser } from '@/lib/rbac';
import {
  DataTable,
  type DataTableQueryState,
} from '@/components/shared/data-table';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

export interface CompanyVehicleItem {
  id: string;
  plateNumber: string;
  vehicleType: string | null;
  capacityLiter: number | null;
  isActive: boolean;
}

export interface ThirdPartyCompanyItem {
  id: string;
  companyCode: string;
  name: string;
  contactPerson: string | null;
  phoneNumber: string | null;
  phoneMasked?: boolean;
  address: string | null;
  isActive: boolean;
  createdAt: string;
  vehicles: CompanyVehicleItem[];
  vehicleCount: number;
  disposalCount: number;
}

export interface WasteTypeOption {
  id: string;
  code: string;
  name: string;
}

export interface SupervisorOption {
  id: string;
  username: string;
  fullName: string;
}

export interface TariffConfigItem {
  id: string;
  code: string;
  name: string;
  serviceType: string;
  calculationBasis: string | null;
  baseAmount: number | string | null;
  taxPercent: number | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  status: 'MENUNGGU_VALIDASI' | 'AKTIF' | 'NONAKTIF';
  sourceDocument: string | null;
  createdAt: string;
}

export interface ReceiptSummaryItem {
  id: string;
  receiptNumber: string;
  issuedAt: string;
  totalAmount: number | string | null;
  status: string;
  cancelReason: string | null;
  reprintCount: number;
}

export interface WasteDisposalRow {
  id: string;
  transactionCode: string;
  thirdPartyCompanyId: string;
  companyVehicleId: string | null;
  wasteTypeId: string | null;
  wasteOrigin: string | null;
  volumeLiter: number | null;
  baseAmount: number | string | null;
  taxAmount: number | string | null;
  totalAmount: number | string | null;
  paymentStatus: string;
  status: string;
  tariffStatus: 'MENUNGGU_VALIDASI' | 'AKTIF' | 'NONAKTIF';
  disposedAt: string;
  notes: string | null;
  cancelReason: string | null;
  thirdPartyCompanyRel: {
    id: string;
    companyCode: string;
    name: string;
    phoneNumber: string | null;
  };
  companyVehicleRel: {
    id: string;
    plateNumber: string;
    vehicleType: string | null;
    capacityLiter: number | null;
  } | null;
  wasteTypeRel: {
    id: string;
    code: string;
    name: string;
  } | null;
  tariffConfigRel: {
    id: string;
    code: string;
    name: string;
    calculationBasis: string | null;
    taxPercent: number | null;
  } | null;
  cancelApprovedByRel: {
    id: string;
    username: string;
    fullName: string;
  } | null;
  createdByRel: {
    id: string;
    username: string;
    fullName: string;
  } | null;
  activeReceipt: ReceiptSummaryItem | null;
  receiptsWasteDisposalId: ReceiptSummaryItem[];
}

export interface RecapTotalsShape {
  transactionCount: number;
  totalVolumeLiter: number;
  totalBaseAmount: number | string;
  totalTaxAmount: number | string;
  totalBilledAmount: number | string;
  activeReceiptCount: number;
  totalRevenueAmount: number | string;
  unpaidCount: number;
  awaitingValidationCount: number;
}

export interface WasteDisposalRecapData {
  period: {
    dateFrom: string | null;
    dateTo: string | null;
  };
  tariffStatus: 'AKTIF' | 'MENUNGGU_VALIDASI';
  totals: RecapTotalsShape;
  dailyRecap: Array<{ date: string } & RecapTotalsShape>;
  monthlyRecap: Array<{ month: string } & RecapTotalsShape>;
  byCompany: Array<
    {
      companyId: string;
      companyCode: string;
      companyName: string;
    } & RecapTotalsShape
  >;
  byWasteType: Array<
    {
      wasteTypeId: string | null;
      wasteTypeCode: string;
      wasteTypeName: string;
    } & RecapTotalsShape
  >;
}

const DEFAULT_TABLE_QUERY: DataTableQueryState = {
  page: 1,
  pageSize: 20,
  search: '',
  sort: '',
  status: '',
  dateFrom: '',
  dateTo: '',
};

function formatRupiah(amount: number | string | null | undefined): string {
  if (amount === null || amount === undefined) return '-';
  const num = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(num)) return `Rp${amount}`;
  return `Rp${num.toLocaleString('id-ID')}`;
}

function formatWibDateTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  try {
    return (
      new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso)) + ' WIB'
    );
  } catch {
    return iso;
  }
}

function formatIsoDateOnly(iso: string | null | undefined): string {
  if (!iso) return '-';
  return iso.slice(0, 10);
}

function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getStartOfMonthIsoDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function buildQueryString(q: DataTableQueryState): string {
  const params = new URLSearchParams();
  params.set('page', String(q.page));
  params.set('pageSize', String(q.pageSize));
  if (q.search) params.set('search', q.search);
  if (q.sort) params.set('sort', q.sort);
  if (q.status) params.set('status', q.status);
  if (q.dateFrom) params.set('dateFrom', q.dateFrom);
  if (q.dateTo) params.set('dateTo', q.dateTo);
  return params.toString();
}

export interface WasteDisposalsModuleClientProps {
  user: AuthenticatedUser;
  initialStats: {
    transactionCount: number;
    totalVolumeLiter: number;
    activeReceiptCount: number;
    totalRevenueAmount: number | string;
    unpaidCount: number;
    awaitingValidationCount: number;
  };
  initialActiveTariff: TariffConfigItem | null;
  companyOptions: ThirdPartyCompanyItem[];
  wasteTypes: WasteTypeOption[];
  supervisors: SupervisorOption[];
}

export function WasteDisposalsModuleClient({
  user,
  initialStats,
  initialActiveTariff,
  companyOptions: initialCompanyOptions,
  wasteTypes,
  supervisors,
}: WasteDisposalsModuleClientProps) {
  const router = useRouter();

  const isOperator = user.roleCode === 'OPERATOR';
  const isAdmin = user.roleCode === 'ADMIN';
  const canManageCompanies = hasRole(user.roleCode, ['OPERATOR', 'ADMIN']);
  const canViewTariffs = hasRole(user.roleCode, [
    'ADMIN',
    'PENGAWAS',
    'OPERATOR',
  ]);
  const canPrintReceipt = hasRole(user.roleCode, [
    'OPERATOR',
    'PENGAWAS',
    'ADMIN',
  ]);
  const canViewRecap = hasRole(user.roleCode, [
    'OPERATOR',
    'PENGAWAS',
    'PIMPINAN',
    'ADMIN',
  ]);

  const [activeTab, setActiveTab] = React.useState<string>('transaksi');
  const [stats, setStats] = React.useState(initialStats);
  const [activeTariff, setActiveTariff] =
    React.useState<TariffConfigItem | null>(initialActiveTariff);
  const [companySelectList, setCompanySelectList] = React.useState<
    ThirdPartyCompanyItem[]
  >(initialCompanyOptions);

  /* ---- Tab 1: Transaksi State ---- */
  const [disposalQuery, setDisposalQuery] =
    React.useState<DataTableQueryState>(DEFAULT_TABLE_QUERY);
  const [disposals, setDisposals] = React.useState<WasteDisposalRow[]>([]);
  const [disposalTotal, setDisposalTotal] = React.useState(0);
  const [disposalPages, setDisposalPages] = React.useState(0);
  const [disposalLoading, setDisposalLoading] = React.useState(true);
  const [disposalError, setDisposalError] = React.useState<string | null>(null);

  /* ---- Tab 2: Perusahaan & Kendaraan State ---- */
  const [companyQuery, setCompanyQuery] =
    React.useState<DataTableQueryState>(DEFAULT_TABLE_QUERY);
  const [companies, setCompanies] = React.useState<ThirdPartyCompanyItem[]>([]);
  const [companyTotal, setCompanyTotal] = React.useState(0);
  const [companyPages, setCompanyPages] = React.useState(0);
  const [companyLoading, setCompanyLoading] = React.useState(false);
  const [companyError, setCompanyError] = React.useState<string | null>(null);

  /* ---- Tab 3: Konfigurasi Tarif State ---- */
  const [tariffQuery, setTariffQuery] =
    React.useState<DataTableQueryState>(DEFAULT_TABLE_QUERY);
  const [tariffs, setTariffs] = React.useState<TariffConfigItem[]>([]);
  const [tariffTotal, setTariffTotal] = React.useState(0);
  const [tariffPages, setTariffPages] = React.useState(0);
  const [tariffLoading, setTariffLoading] = React.useState(false);
  const [tariffError, setTariffError] = React.useState<string | null>(null);

  /* ---- Tab 4: Rekap State ---- */
  const [recapFrom, setRecapFrom] = React.useState('');
  const [recapTo, setRecapTo] = React.useState('');
  const [recapData, setRecapData] =
    React.useState<WasteDisposalRecapData | null>(null);
  const [recapLoading, setRecapLoading] = React.useState(false);

  /* ---- Dialogs State ---- */
  // 1. Catat Pembuangan Baru (OPERATOR)
  const [createDisposalOpen, setCreateDisposalOpen] = React.useState(false);
  const [dispCompanyId, setDispCompanyId] = React.useState('');
  const [dispVehicleId, setDispVehicleId] = React.useState('NONE');
  const [dispWasteTypeId, setDispWasteTypeId] = React.useState(
    wasteTypes[0]?.id ?? 'NONE'
  );
  const [dispWasteOrigin, setDispWasteOrigin] = React.useState('');
  const [dispVolumeLiter, setDispVolumeLiter] = React.useState('');
  const [dispNotes, setDispNotes] = React.useState('');
  const [isSubmittingDisposal, setIsSubmittingDisposal] = React.useState(false);

  // 2. Rincian Transaksi Dialog
  const [selectedDisposal, setSelectedDisposal] =
    React.useState<WasteDisposalRow | null>(null);

  // 3. Pembatalan Transaksi + Persetujuan Pengawas (OPERATOR)
  const [cancelTarget, setCancelTarget] =
    React.useState<WasteDisposalRow | null>(null);
  const [cancelReason, setCancelReason] = React.useState('');
  const [cancelApproverId, setCancelApproverId] = React.useState(
    supervisors[0]?.id ?? ''
  );
  const [isCancelling, setIsCancelling] = React.useState(false);

  // 4. Penerbitan Kwitansi Loading ID
  const [issuingReceiptId, setIssuingReceiptId] = React.useState<string | null>(
    null
  );

  // 5. Tambah Perusahaan Baru (OPERATOR / ADMIN)
  const [createCompanyOpen, setCreateCompanyOpen] = React.useState(false);
  const [compCode, setCompCode] = React.useState('');
  const [compName, setCompName] = React.useState('');
  const [compContact, setCompContact] = React.useState('');
  const [compPhone, setCompPhone] = React.useState('');
  const [compAddress, setCompAddress] = React.useState('');
  const [isSubmittingCompany, setIsSubmittingCompany] = React.useState(false);

  // 6. Kelola Kendaraan Perusahaan Dialog
  const [vehicleModalCompany, setVehicleModalCompany] =
    React.useState<ThirdPartyCompanyItem | null>(null);
  const [vehicleList, setVehicleList] = React.useState<CompanyVehicleItem[]>([]);
  const [vehicleLoading, setVehicleLoading] = React.useState(false);
  const [newPlateNumber, setNewPlateNumber] = React.useState('');
  const [newVehicleType, setNewVehicleType] = React.useState('');
  const [newCapacityLiter, setNewCapacityLiter] = React.useState('');
  const [isSubmittingVehicle, setIsSubmittingVehicle] = React.useState(false);

  // 7. Tambah / Ubah Konfigurasi Tarif (ADMIN)
  const [tariffDialogOpen, setTariffDialogOpen] = React.useState(false);
  const [editingTariff, setEditingTariff] =
    React.useState<TariffConfigItem | null>(null);
  const [tfCode, setTfCode] = React.useState('');
  const [tfName, setTfName] = React.useState('');
  const [tfServiceType, setTfServiceType] = React.useState('PIHAK_KETIGA');
  const [tfBasis, setTfBasis] = React.useState('PER_TRANSAKSI');
  const [tfBaseAmount, setTfBaseAmount] = React.useState('');
  const [tfTaxPercent, setTfTaxPercent] = React.useState('');
  const [tfEffectiveFrom, setTfEffectiveFrom] = React.useState('');
  const [tfEffectiveTo, setTfEffectiveTo] = React.useState('');
  const [tfStatus, setTfStatus] = React.useState<
    'MENUNGGU_VALIDASI' | 'AKTIF' | 'NONAKTIF'
  >('MENUNGGU_VALIDASI');
  const [tfSourceDoc, setTfSourceDoc] = React.useState('');
  const [isSubmittingTariff, setIsSubmittingTariff] = React.useState(false);

  /* ---- Data Fetchers ---- */
  const refreshSummaryStats = React.useCallback(async () => {
    try {
      const sumRes = await fetch('/api/dashboard/summary');
      if (sumRes.ok) {
        const json = await sumRes.json();
        if (json.data?.wasteDisposals) {
          setStats({
            transactionCount: json.data.wasteDisposals.transactionCount ?? 0,
            totalVolumeLiter: json.data.wasteDisposals.totalVolumeLiter ?? 0,
            activeReceiptCount: json.data.wasteDisposals.activeReceiptCount ?? 0,
            totalRevenueAmount: json.data.wasteDisposals.totalRevenueAmount ?? 0,
            unpaidCount: json.data.wasteDisposals.unpaidCount ?? 0,
            awaitingValidationCount:
              json.data.wasteDisposals.awaitingValidationCount ?? 0,
          });
        }
      }
    } catch {
      // Abaikan kegagalan penyegaran latar belakang
    }
  }, []);

  const fetchDisposals = React.useCallback(
    async (q: DataTableQueryState) => {
      setDisposalLoading(true);
      setDisposalError(null);
      try {
        const res = await fetch(`/api/waste-disposals?${buildQueryString(q)}`);
        const json = await res.json();
        if (!res.ok) {
          setDisposalError(json.message ?? 'Gagal memuat daftar pembuangan.');
          return;
        }
        setDisposals(json.data as WasteDisposalRow[]);
        setDisposalTotal(json.totalItems ?? 0);
        setDisposalPages(json.totalPages ?? 0);
      } catch {
        setDisposalError('Gagal terhubung ke server.');
      } finally {
        setDisposalLoading(false);
      }
    },
    []
  );

  const fetchCompanies = React.useCallback(async (q: DataTableQueryState) => {
    setCompanyLoading(true);
    setCompanyError(null);
    try {
      const res = await fetch(
        `/api/third-party-companies?${buildQueryString(q)}`
      );
      const json = await res.json();
      if (!res.ok) {
        setCompanyError(
          json.message ?? 'Gagal memuat daftar perusahaan pihak ketiga.'
        );
        return;
      }
      const list = json.data as ThirdPartyCompanyItem[];
      setCompanies(list);
      setCompanyTotal(json.totalItems ?? 0);
      setCompanyPages(json.totalPages ?? 0);

      // Segarkan opsi dropdown perusahaan aktif untuk form pembuangan
      const allActiveRes = await fetch(
        '/api/third-party-companies?status=AKTIF&pageSize=100'
      );
      if (allActiveRes.ok) {
        const allJson = await allActiveRes.json();
        setCompanySelectList(allJson.data as ThirdPartyCompanyItem[]);
      }
    } catch {
      setCompanyError('Gagal terhubung ke server.');
    } finally {
      setCompanyLoading(false);
    }
  }, []);

  const fetchTariffs = React.useCallback(async (q: DataTableQueryState) => {
    if (!canViewTariffs) return;
    setTariffLoading(true);
    setTariffError(null);
    try {
      const res = await fetch(`/api/tariff-configs?${buildQueryString(q)}`);
      const json = await res.json();
      if (!res.ok) {
        setTariffError(
          json.message ?? 'Gagal memuat daftar konfigurasi tarif.'
        );
        return;
      }
      const list = json.data as TariffConfigItem[];
      setTariffs(list);
      setTariffTotal(json.totalItems ?? 0);
      setTariffPages(json.totalPages ?? 0);

      const currentActive =
        list.find(
          (t) =>
            t.serviceType === 'PIHAK_KETIGA' &&
            t.status === 'AKTIF' &&
            t.baseAmount !== null
        ) ?? null;
      setActiveTariff(currentActive);
    } catch {
      setTariffError('Gagal terhubung ke server.');
    } finally {
      setTariffLoading(false);
    }
  }, [canViewTariffs]);

  const fetchRecap = React.useCallback(
    async (fromVal: string, toVal: string) => {
      if (!canViewRecap) return;
      setRecapLoading(true);
      try {
        const params = new URLSearchParams();
        if (fromVal) params.set('dateFrom', fromVal);
        if (toVal) params.set('dateTo', toVal);
        const qs = params.toString() ? `?${params.toString()}` : '';
        const res = await fetch(`/api/waste-disposals/recap${qs}`);
        const json = await res.json();
        if (res.ok) {
          setRecapData(json.data as WasteDisposalRecapData);
        } else {
          toast.error(json.message ?? 'Gagal memuat rekap penerimaan.');
        }
      } catch {
        toast.error('Gagal terhubung ke server saat memuat rekap.');
      } finally {
        setRecapLoading(false);
      }
    },
    [canViewRecap]
  );

  React.useEffect(() => {
    void fetchDisposals(disposalQuery);
  }, [disposalQuery, fetchDisposals]);

  React.useEffect(() => {
    if (activeTab === 'perusahaan') {
      void fetchCompanies(companyQuery);
    }
  }, [activeTab, companyQuery, fetchCompanies]);

  React.useEffect(() => {
    if (activeTab === 'tarif' && canViewTariffs) {
      void fetchTariffs(tariffQuery);
    }
  }, [activeTab, canViewTariffs, tariffQuery, fetchTariffs]);

  React.useEffect(() => {
    if (activeTab === 'rekap' && canViewRecap && !recapData) {
      void fetchRecap(recapFrom, recapTo);
    }
  }, [activeTab, canViewRecap, recapData, recapFrom, recapTo, fetchRecap]);

  /* ---- Selected Company Vehicles for Create Disposal Form ---- */
  const availableVehiclesForSelectedCompany = React.useMemo(() => {
    const found = companySelectList.find((c) => c.id === dispCompanyId);
    if (!found) return [];
    return (found.vehicles ?? []).filter((v) => v.isActive);
  }, [companySelectList, dispCompanyId]);

  /* ---- Handlers ---- */
  async function handleCreateDisposal(e: React.FormEvent) {
    e.preventDefault();
    if (!dispCompanyId) {
      toast.error('Pilih perusahaan pihak ketiga terlebih dahulu.');
      return;
    }
    setIsSubmittingDisposal(true);
    try {
      const payload = {
        thirdPartyCompanyId: dispCompanyId,
        companyVehicleId: dispVehicleId !== 'NONE' ? dispVehicleId : null,
        wasteTypeId: dispWasteTypeId !== 'NONE' ? dispWasteTypeId : null,
        wasteOrigin: dispWasteOrigin.trim() || null,
        volumeLiter: dispVolumeLiter ? Number(dispVolumeLiter) : null,
        notes: dispNotes.trim() || null,
      };
      const res = await fetch('/api/waste-disposals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal mencatat pembuangan limbah.');
        return;
      }
      toast.success(
        `Pembuangan limbah ${json.data.transactionCode} berhasil dicatat.`
      );
      setCreateDisposalOpen(false);
      setDispWasteOrigin('');
      setDispVolumeLiter('');
      setDispNotes('');
      void fetchDisposals(disposalQuery);
      void refreshSummaryStats();
      if (recapData) void fetchRecap(recapFrom, recapTo);
    } catch {
      toast.error('Gagal terhubung ke server.');
    } finally {
      setIsSubmittingDisposal(false);
    }
  }

  async function handleIssueReceipt(row: WasteDisposalRow) {
    setIssuingReceiptId(row.id);
    try {
      const res = await fetch(`/api/waste-disposals/${row.id}/receipt`, {
        method: 'POST',
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal menerbitkan kwitansi.');
        return;
      }
      toast.success(
        `Kwitansi ${json.data.receiptNumber} berhasil diterbitkan.`
      );
      void fetchDisposals(disposalQuery);
      void refreshSummaryStats();
      if (recapData) void fetchRecap(recapFrom, recapTo);
      router.push(`/limbah-pihak-ketiga/kwitansi/${json.data.id}`);
    } catch {
      toast.error('Gagal terhubung ke server.');
    } finally {
      setIssuingReceiptId(null);
    }
  }

  async function handleReprintReceipt(receiptId: string) {
    try {
      const res = await fetch(`/api/receipts/${receiptId}/print`, {
        method: 'GET',
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal memproses cetak ulang kwitansi.');
        return;
      }
      toast.success(
        `Salinan cetak ulang ke-${json.data.reprintCount} berhasil dicatat.`
      );
      void fetchDisposals(disposalQuery);
      router.push(`/limbah-pihak-ketiga/kwitansi/${receiptId}`);
    } catch {
      toast.error('Gagal terhubung ke server.');
    }
  }

  async function handleCancelDisposal(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelTarget) return;
    if (cancelReason.trim().length < 5) {
      toast.error('Alasan pembatalan wajib diisi minimal 5 karakter.');
      return;
    }
    if (!cancelApproverId) {
      toast.error('Pilih Pengawas yang menyetujui pembatalan.');
      return;
    }

    setIsCancelling(true);
    try {
      const res = await fetch(
        `/api/waste-disposals/${cancelTarget.id}/cancel`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reason: cancelReason.trim(),
            approvedBy: cancelApproverId,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal membatalkan transaksi.');
        return;
      }
      toast.success(
        `Transaksi ${cancelTarget.transactionCode} telah dibatalkan dan dikeluarkan dari rekap.`
      );
      setCancelTarget(null);
      setCancelReason('');
      void fetchDisposals(disposalQuery);
      void refreshSummaryStats();
      if (recapData) void fetchRecap(recapFrom, recapTo);
    } catch {
      toast.error('Gagal terhubung ke server.');
    } finally {
      setIsCancelling(false);
    }
  }

  async function handleCreateCompany(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmittingCompany(true);
    try {
      const res = await fetch('/api/third-party-companies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyCode: compCode.trim().toUpperCase(),
          name: compName.trim(),
          contactPerson: compContact.trim() || null,
          phoneNumber: compPhone.trim() || null,
          address: compAddress.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal menambah perusahaan pihak ketiga.');
        return;
      }
      toast.success(`Perusahaan ${json.data.name} berhasil ditambahkan.`);
      setCreateCompanyOpen(false);
      setCompCode('');
      setCompName('');
      setCompContact('');
      setCompPhone('');
      setCompAddress('');
      void fetchCompanies(companyQuery);
    } catch {
      toast.error('Gagal terhubung ke server.');
    } finally {
      setIsSubmittingCompany(false);
    }
  }

  async function openVehiclesModal(company: ThirdPartyCompanyItem) {
    setVehicleModalCompany(company);
    setVehicleLoading(true);
    setNewPlateNumber('');
    setNewVehicleType('');
    setNewCapacityLiter('');
    try {
      const res = await fetch(
        `/api/third-party-companies/${company.id}/vehicles?pageSize=100`
      );
      const json = await res.json();
      if (res.ok) {
        setVehicleList(json.data as CompanyVehicleItem[]);
      }
    } finally {
      setVehicleLoading(false);
    }
  }

  async function handleCreateVehicle(e: React.FormEvent) {
    e.preventDefault();
    if (!vehicleModalCompany) return;
    setIsSubmittingVehicle(true);
    try {
      const res = await fetch(
        `/api/third-party-companies/${vehicleModalCompany.id}/vehicles`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            plateNumber: newPlateNumber.trim().toUpperCase(),
            vehicleType: newVehicleType.trim() || null,
            capacityLiter: newCapacityLiter ? Number(newCapacityLiter) : null,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal menambah kendaraan.');
        return;
      }
      toast.success(`Kendaraan ${json.data.plateNumber} berhasil didaftarkan.`);
      setNewPlateNumber('');
      setNewVehicleType('');
      setNewCapacityLiter('');
      await openVehiclesModal(vehicleModalCompany);
      void fetchCompanies(companyQuery);
    } catch {
      toast.error('Gagal terhubung ke server.');
    } finally {
      setIsSubmittingVehicle(false);
    }
  }

  async function handleToggleVehicleActive(vehicle: CompanyVehicleItem) {
    try {
      const res = await fetch(`/api/company-vehicles/${vehicle.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isActive: !vehicle.isActive,
          reason: vehicle.isActive
            ? 'Penonaktifan kendaraan pihak ketiga dari daftar operasional'
            : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal memperbarui status kendaraan.');
        return;
      }
      toast.success(
        `Status kendaraan ${vehicle.plateNumber} diperbarui menjadi ${
          json.data.isActive ? 'AKTIF' : 'NONAKTIF'
        }.`
      );
      if (vehicleModalCompany) {
        await openVehiclesModal(vehicleModalCompany);
      }
      void fetchCompanies(companyQuery);
    } catch {
      toast.error('Gagal terhubung ke server.');
    }
  }

  function openNewTariffDialog() {
    setEditingTariff(null);
    setTfCode('');
    setTfName('');
    setTfServiceType('PIHAK_KETIGA');
    setTfBasis('PER_TRANSAKSI');
    setTfBaseAmount('');
    setTfTaxPercent('');
    setTfEffectiveFrom('');
    setTfEffectiveTo('');
    setTfStatus('MENUNGGU_VALIDASI');
    setTfSourceDoc('');
    setTariffDialogOpen(true);
  }

  function openEditTariffDialog(tariff: TariffConfigItem) {
    setEditingTariff(tariff);
    setTfCode(tariff.code);
    setTfName(tariff.name);
    setTfServiceType(tariff.serviceType);
    setTfBasis(tariff.calculationBasis ?? 'PER_TRANSAKSI');
    setTfBaseAmount(
      tariff.baseAmount !== null ? String(tariff.baseAmount) : ''
    );
    setTfTaxPercent(
      tariff.taxPercent !== null ? String(tariff.taxPercent) : ''
    );
    setTfEffectiveFrom(
      tariff.effectiveFrom ? tariff.effectiveFrom.slice(0, 10) : ''
    );
    setTfEffectiveTo(tariff.effectiveTo ? tariff.effectiveTo.slice(0, 10) : '');
    setTfStatus(tariff.status);
    setTfSourceDoc(tariff.sourceDocument ?? '');
    setTariffDialogOpen(true);
  }

  async function handleSaveTariff(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmittingTariff(true);
    try {
      const payload = {
        ...(editingTariff ? {} : { code: tfCode.trim().toUpperCase(), serviceType: tfServiceType }),
        name: tfName.trim(),
        calculationBasis: tfBasis || null,
        baseAmount: tfBaseAmount.trim() !== '' ? Number(tfBaseAmount) : null,
        taxPercent: tfTaxPercent.trim() !== '' ? Number(tfTaxPercent) : null,
        effectiveFrom: tfEffectiveFrom || null,
        effectiveTo: tfEffectiveTo || null,
        status: tfStatus,
        sourceDocument: tfSourceDoc.trim() || null,
      };

      const url = editingTariff
        ? `/api/tariff-configs/${editingTariff.id}`
        : '/api/tariff-configs';
      const method = editingTariff ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal menyimpan konfigurasi tarif.');
        return;
      }
      toast.success(
        editingTariff
          ? `Konfigurasi tarif ${json.data.code} berhasil diperbarui.`
          : `Konfigurasi tarif ${json.data.code} berhasil ditambahkan.`
      );
      setTariffDialogOpen(false);
      void fetchTariffs(tariffQuery);
    } catch {
      toast.error('Gagal terhubung ke server.');
    } finally {
      setIsSubmittingTariff(false);
    }
  }

  /* ---- Column Definitions ---- */
  const disposalColumns = React.useMemo<Array<ColumnDef<WasteDisposalRow, unknown>>>(
    () => [
      {
        accessorKey: 'transactionCode',
        header: 'Transaksi & Waktu',
        meta: { sortField: 'transactionCode' },
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <p className="font-mono text-xs font-bold text-sky-800">
              {row.original.transactionCode}
            </p>
            <p className="font-mono text-[11px] text-slate-500">
              {formatWibDateTime(row.original.disposedAt)}
            </p>
          </div>
        ),
      },
      {
        id: 'company',
        header: 'Perusahaan & Kendaraan',
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-slate-900">
              {row.original.thirdPartyCompanyRel.name}
            </p>
            <p className="font-mono text-xs text-slate-500">
              {row.original.thirdPartyCompanyRel.companyCode}
              {row.original.companyVehicleRel
                ? ` • ${row.original.companyVehicleRel.plateNumber}`
                : ''}
            </p>
          </div>
        ),
      },
      {
        id: 'wasteInfo',
        header: 'Jenis & Volume',
        meta: { sortField: 'volumeLiter' },
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-slate-800">
              {row.original.wasteTypeRel?.name ?? 'Belum Ditetapkan'}
            </p>
            <p className="font-mono text-xs font-semibold tabular-nums text-slate-700">
              {row.original.volumeLiter !== null
                ? `${row.original.volumeLiter.toLocaleString('id-ID')} L`
                : '-'}
              {row.original.wasteOrigin
                ? ` • ${row.original.wasteOrigin}`
                : ''}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'totalAmount',
        header: 'Nominal Bayar',
        meta: { sortField: 'totalAmount', align: 'right' },
        cell: ({ row }) => {
          if (row.original.totalAmount === null) {
            return (
              <div className="flex justify-end">
                <StatusBadge status="MENUNGGU_VALIDASI" />
              </div>
            );
          }
          return (
            <div className="space-y-0.5 text-right">
              <p className="font-mono text-sm font-bold tabular-nums text-slate-900">
                {formatRupiah(row.original.totalAmount)}
              </p>
              <p className="font-mono text-[11px] tabular-nums text-slate-500">
                Pajak: {formatRupiah(row.original.taxAmount)}
              </p>
            </div>
          );
        },
      },
      {
        accessorKey: 'status',
        header: 'Status & Kwitansi',
        meta: { sortField: 'status' },
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={row.original.status} />
            <StatusBadge status={row.original.paymentStatus} />
            {row.original.activeReceipt ? (
              <span className="rounded bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
                {row.original.activeReceipt.receiptNumber}
              </span>
            ) : null}
          </div>
        ),
      },
      {
        id: 'actions',
        header: 'Aksi',
        cell: ({ row }) => {
          const item = row.original;
          const activeRec = item.activeReceipt;
          const isCancelled = item.status === 'BATAL';

          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSelectedDisposal(item)}
              >
                <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Rincian</span>
              </Button>

              {isOperator && !isCancelled && !activeRec ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={issuingReceiptId === item.id}
                  onClick={() => void handleIssueReceipt(item)}
                >
                  <Receipt className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>
                    {issuingReceiptId === item.id
                      ? 'Menerbitkan...'
                      : 'Kwitansi'}
                  </span>
                </Button>
              ) : null}

              {canPrintReceipt && activeRec ? (
                <>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/limbah-pihak-ketiga/kwitansi/${activeRec.id}`}>
                      <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>Cetak</span>
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleReprintReceipt(activeRec.id)}
                  >
                    <span>Salinan</span>
                  </Button>
                </>
              ) : null}

              {isOperator && !isCancelled ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-rose-200 text-rose-700 hover:bg-rose-50"
                  onClick={() => {
                    setCancelTarget(item);
                    setCancelReason('');
                  }}
                >
                  <Ban className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Batal</span>
                </Button>
              ) : null}
            </div>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canPrintReceipt, isOperator, issuingReceiptId]
  );

  const companyColumns = React.useMemo<
    Array<ColumnDef<ThirdPartyCompanyItem, unknown>>
  >(
    () => [
      {
        accessorKey: 'companyCode',
        header: 'Kode',
        meta: { sortField: 'companyCode' },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-bold text-sky-800">
            {row.original.companyCode}
          </span>
        ),
      },
      {
        accessorKey: 'name',
        header: 'Nama Perusahaan',
        meta: { sortField: 'name' },
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-slate-900">{row.original.name}</p>
            {row.original.address ? (
              <p className="line-clamp-1 text-xs text-slate-500">
                {row.original.address}
              </p>
            ) : null}
          </div>
        ),
      },
      {
        id: 'contact',
        header: 'Narahubung & Telepon',
        cell: ({ row }) => (
          <div className="text-xs text-slate-700">
            <p className="font-medium">{row.original.contactPerson ?? '-'}</p>
            <p className="font-mono text-slate-500">
              {row.original.phoneNumber ?? '-'}
            </p>
          </div>
        ),
      },
      {
        id: 'vehicles',
        header: 'Armada Terdaftar',
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-md bg-sky-50 px-2 py-0.5 font-mono text-xs font-semibold text-sky-800">
              {row.original.vehicleCount} Kendaraan
            </span>
            <span className="font-mono text-xs text-slate-500">
              • {row.original.disposalCount} Transaksi
            </span>
          </div>
        ),
      },
      {
        accessorKey: 'isActive',
        header: 'Status',
        cell: ({ row }) => (
          <StatusBadge status={row.original.isActive ? 'AKTIF' : 'NONAKTIF'} />
        ),
      },
      {
        id: 'actions',
        header: 'Kendaraan',
        cell: ({ row }) => (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void openVehiclesModal(row.original)}
          >
            <Truck className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>
              {canManageCompanies ? 'Kelola Kendaraan' : 'Lihat Kendaraan'}
            </span>
          </Button>
        ),
      },
    ],
    [canManageCompanies]
  );

  const tariffColumns = React.useMemo<
    Array<ColumnDef<TariffConfigItem, unknown>>
  >(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode Tarif',
        meta: { sortField: 'code' },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-bold text-sky-800">
            {row.original.code}
          </span>
        ),
      },
      {
        accessorKey: 'name',
        header: 'Nama & Dokumen Sumber',
        meta: { sortField: 'name' },
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-slate-900">{row.original.name}</p>
            <p className="text-xs text-slate-500">
              Dokumen: {row.original.sourceDocument ?? 'Menunggu dokumen resmi'}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'serviceType',
        header: 'Layanan & Dasar Hitung',
        cell: ({ row }) => (
          <div className="space-y-0.5 text-xs">
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono font-semibold text-slate-800">
              {row.original.serviceType}
            </span>
            <p className="font-mono text-[11px] text-slate-500">
              Basis: {row.original.calculationBasis ?? 'MENUNGGU_VALIDASI'}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'baseAmount',
        header: 'Tarif Dasar & Pajak',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <div className="text-right">
            <p className="font-mono text-sm font-bold tabular-nums text-slate-900">
              {row.original.baseAmount !== null
                ? formatRupiah(row.original.baseAmount)
                : 'Belum Ditetapkan'}
            </p>
            <p className="font-mono text-[11px] text-slate-500">
              Pajak:{' '}
              {row.original.taxPercent !== null
                ? `${row.original.taxPercent}%`
                : 'Belum Ditetapkan'}
            </p>
          </div>
        ),
      },
      {
        id: 'validity',
        header: 'Masa Berlaku',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600">
            {formatIsoDateOnly(row.original.effectiveFrom)} s.d.{' '}
            {formatIsoDateOnly(row.original.effectiveTo)}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        meta: { sortField: 'status' },
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      ...(isAdmin
        ? [
            {
              id: 'actions',
              header: 'Aksi Admin',
              cell: ({ row }: { row: { original: TariffConfigItem } }) => (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openEditTariffDialog(row.original)}
                >
                  <span>Ubah / Aktifkan</span>
                </Button>
              ),
            } satisfies ColumnDef<TariffConfigItem, unknown>,
          ]
        : []),
    ],
    [isAdmin]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'SIMPAL', href: '/dashboard' },
          { label: 'Limbah Pihak Ketiga' },
        ]}
        title="Pembuangan Limbah Pihak Ketiga & Kwitansi"
        description="Pencatatan pembuangan limbah swasta/pihak ketiga, perhitungan tarif & pajak otomatis berbasis BigInt, penerbitan kwitansi bernomor urut, serta rekap penerimaan."
        badge={
          <StatusBadge
            status={activeTariff ? 'AKTIF' : 'MENUNGGU_VALIDASI'}
            label={
              activeTariff
                ? `TARIF AKTIF: ${activeTariff.code}`
                : 'TARIF: MENUNGGU VALIDASI'
            }
            mono
          />
        }
        actions={
          isOperator ? (
            <Button
              type="button"
              onClick={() => {
                if (!dispCompanyId && companySelectList[0]) {
                  setDispCompanyId(companySelectList[0].id);
                }
                setCreateDisposalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              <span>Catat Pembuangan Limbah</span>
            </Button>
          ) : null
        }
      />

      {/* Banner Peringatan bila Tarif Resmi Belum Aktif */}
      {!activeTariff ? (
        <Alert className="border-amber-300 bg-amber-50/90 text-amber-950">
          <AlertTriangle
            className="h-4 w-4 text-amber-700"
            strokeWidth={2}
            aria-hidden="true"
          />
          <AlertTitle className="font-heading text-sm font-bold">
            Konfigurasi Tarif Resmi Berstatus MENUNGGU_VALIDASI
          </AlertTitle>
          <AlertDescription className="mt-1 text-xs leading-relaxed text-amber-900">
            Nilai tarif dasar dan pajak pembuangan limbah pihak ketiga belum dikunci sampai dokumen resmi perusahaan diterima (butir wawancara{' '}
            <span className="font-mono font-semibold">A-12</span>). Operator tetap dapat mencatat transaksi pembuangan dengan lencana{' '}
            <span className="font-mono font-semibold">MENUNGGU_VALIDASI</span>; penerbitan kwitansi otomatis dibuka setelah Admin Sistem mengaktifkan tarif resmi.
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Strip KPI Operasional */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Transaksi Pembuangan Sah"
          value={stats.transactionCount}
          subtitle={`${stats.unpaidCount} belum terbit kwitansi`}
          icon={Factory}
          tone="primary"
        />
        <StatCard
          label="Total Volume Limbah"
          value={`${Number(stats.totalVolumeLiter).toLocaleString('id-ID')} L`}
          subtitle={`${(Number(stats.totalVolumeLiter) / 1000).toLocaleString(
            'id-ID',
            { maximumFractionDigits: 2 }
          )} m³ limbah tercatat`}
          icon={Droplets}
          tone="teal"
        />
        <StatCard
          label="Kwitansi Aktif Diterbitkan"
          value={stats.activeReceiptCount}
          subtitle={
            stats.awaitingValidationCount > 0
              ? `${stats.awaitingValidationCount} menunggu validasi tarif`
              : 'Seluruh kwitansi bernomor urut unik'
          }
          icon={FileCheck2}
          tone={stats.awaitingValidationCount > 0 ? 'amber' : 'teal'}
        />
        <StatCard
          label="Penerimaan Kwitansi Sah"
          value={formatRupiah(stats.totalRevenueAmount)}
          subtitle="Transaksi batal otomatis dikecualikan"
          icon={Coins}
          tone="primary"
        />
      </div>

      {/* 4 Tab Modul Utama */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="flex h-auto flex-wrap justify-start gap-1 bg-slate-200/70 p-1">
          <TabsTrigger value="transaksi" className="min-h-[40px] cursor-pointer">
            Transaksi Pembuangan
          </TabsTrigger>
          <TabsTrigger value="perusahaan" className="min-h-[40px] cursor-pointer">
            Perusahaan &amp; Kendaraan
          </TabsTrigger>
          {canViewTariffs ? (
            <TabsTrigger value="tarif" className="min-h-[40px] cursor-pointer">
              Konfigurasi Tarif
            </TabsTrigger>
          ) : null}
          {canViewRecap ? (
            <TabsTrigger value="rekap" className="min-h-[40px] cursor-pointer">
              Rekap Penerimaan
            </TabsTrigger>
          ) : null}
        </TabsList>

        {/* TAB 1: TRANSAKSI PEMBUANGAN */}
        <TabsContent value="transaksi" className="space-y-4">
          <DataTable
            columns={disposalColumns}
            data={disposals}
            totalItems={disposalTotal}
            totalPages={disposalPages}
            query={disposalQuery}
            onQueryChange={(next) =>
              setDisposalQuery((prev) => ({ ...prev, ...next }))
            }
            isLoading={disposalLoading}
            errorMessage={disposalError}
            onRetry={() => void fetchDisposals(disposalQuery)}
            searchPlaceholder="Cari nomor transaksi, nomor kwitansi, perusahaan, atau plat kendaraan..."
            statusOptions={[
              { value: 'TERCATAT', label: 'Status: Tercatat' },
              { value: 'SELESAI', label: 'Status: Selesai' },
              { value: 'BELUM_BAYAR', label: 'Pembayaran: Belum Bayar' },
              { value: 'LUNAS', label: 'Pembayaran: Lunas' },
              {
                value: 'MENUNGGU_VALIDASI',
                label: 'Tarif: Menunggu Validasi',
              },
              { value: 'BATAL', label: 'Status: Batal' },
            ]}
            emptyTitle="Belum ada transaksi pembuangan limbah pihak ketiga"
            emptyDescription="Catat transaksi pembuangan limbah baru dari perusahaan pihak ketiga yang terdaftar."
          />
        </TabsContent>

        {/* TAB 2: PERUSAHAAN & KENDARAAN */}
        <TabsContent value="perusahaan" className="space-y-4">
          <DataTable
            columns={companyColumns}
            data={companies}
            totalItems={companyTotal}
            totalPages={companyPages}
            query={companyQuery}
            onQueryChange={(next) =>
              setCompanyQuery((prev) => ({ ...prev, ...next }))
            }
            isLoading={companyLoading}
            errorMessage={companyError}
            onRetry={() => void fetchCompanies(companyQuery)}
            searchPlaceholder="Cari kode perusahaan, nama perusahaan, atau narahubung..."
            statusOptions={[
              { value: 'AKTIF', label: 'Aktif' },
              { value: 'NONAKTIF', label: 'Nonaktif' },
            ]}
            showDateFilter={false}
            toolbarExtra={
              canManageCompanies ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setCreateCompanyOpen(true)}
                >
                  <Building2 className="h-4 w-4" strokeWidth={1.75} />
                  <span>Tambah Perusahaan</span>
                </Button>
              ) : null
            }
            emptyTitle="Belum ada perusahaan pihak ketiga terdaftar"
            emptyDescription="Tambahkan data referensi perusahaan swasta/pihak ketiga beserta armada pengangkutnya."
          />
        </TabsContent>

        {/* TAB 3: KONFIGURASI TARIF */}
        {canViewTariffs ? (
          <TabsContent value="tarif" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2.5 text-xs text-slate-600">
                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-sky-700"
                  strokeWidth={1.75}
                />
                <span>
                  <strong>Aturan Bisnis BR-06:</strong> Tarif dasar dan pajak dikelola terpusat oleh Admin Sistem berdasarkan dokumen resmi perusahaan. Petugas pencatat tidak dapat mengubah tarif pada transaksi.
                </span>
              </div>
              {isAdmin ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={openNewTariffDialog}
                >
                  <Plus className="h-4 w-4" strokeWidth={1.75} />
                  <span>Tambah Konfigurasi Tarif</span>
                </Button>
              ) : null}
            </div>

            <DataTable
              columns={tariffColumns}
              data={tariffs}
              totalItems={tariffTotal}
              totalPages={tariffPages}
              query={tariffQuery}
              onQueryChange={(next) =>
                setTariffQuery((prev) => ({ ...prev, ...next }))
              }
              isLoading={tariffLoading}
              errorMessage={tariffError}
              onRetry={() => void fetchTariffs(tariffQuery)}
              searchPlaceholder="Cari kode tarif, nama tarif, atau dokumen sumber..."
              statusOptions={[
                { value: 'MENUNGGU_VALIDASI', label: 'Menunggu Validasi' },
                { value: 'AKTIF', label: 'Aktif' },
                { value: 'NONAKTIF', label: 'Nonaktif' },
              ]}
              showDateFilter={false}
              emptyTitle="Belum ada konfigurasi tarif"
              emptyDescription="Konfigurasi tarif resmi akan tampil di sini."
            />
          </TabsContent>
        ) : null}

        {/* TAB 4: REKAP PENERIMAAN HARIAN & BULANAN */}
        {canViewRecap ? (
          <TabsContent value="rekap" className="space-y-5">
            {/* Filter Periode Rekap */}
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  Periode Rekap:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setRecapFrom('');
                    setRecapTo('');
                    void fetchRecap('', '');
                  }}
                  className="min-h-[34px] cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-800"
                >
                  Semua Waktu
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const today = getLocalIsoDate(0);
                    setRecapFrom(today);
                    setRecapTo(today);
                    void fetchRecap(today, today);
                  }}
                  className="min-h-[34px] cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-800"
                >
                  Hari Ini
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const start = getStartOfMonthIsoDate();
                    const end = getLocalIsoDate(0);
                    setRecapFrom(start);
                    setRecapTo(end);
                    void fetchRecap(start, end);
                  }}
                  className="min-h-[34px] cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-800"
                >
                  Bulan Ini
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
                  <Calendar
                    className="h-3.5 w-3.5 text-slate-500"
                    strokeWidth={1.75}
                  />
                  <input
                    type="date"
                    aria-label="Rekap dari tanggal"
                    value={recapFrom}
                    onChange={(e) => setRecapFrom(e.target.value)}
                    className="min-h-[30px] bg-transparent font-mono text-xs text-slate-700 focus:outline-none"
                  />
                  <span className="text-xs text-slate-400">—</span>
                  <input
                    type="date"
                    aria-label="Rekap sampai tanggal"
                    value={recapTo}
                    onChange={(e) => setRecapTo(e.target.value)}
                    className="min-h-[30px] bg-transparent font-mono text-xs text-slate-700 focus:outline-none"
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={recapLoading}
                  onClick={() => void fetchRecap(recapFrom, recapTo)}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      recapLoading ? 'animate-spin' : ''
                    }`}
                    strokeWidth={1.75}
                  />
                  <span>Terapkan Rekap</span>
                </Button>
              </div>
            </div>

            {recapData ? (
              <div className="space-y-5">
                {/* Grafik Rekap Bulanan */}
                {recapData.monthlyRecap.length > 0 ? (
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <BarChart3
                          className="h-5 w-5 text-sky-700"
                          strokeWidth={1.75}
                        />
                        <span>Grafik Volume &amp; Transaksi Bulanan</span>
                      </CardTitle>
                      <CardDescription>
                        Rekap transaksi pembuangan sah (tidak termasuk transaksi berstatus BATAL).
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={[...recapData.monthlyRecap].reverse()}
                          >
                            <CartesianGrid
                              strokeDasharray="3 3"
                              stroke="#E2E8F0"
                            />
                            <XAxis
                              dataKey="month"
                              tick={{ fontSize: 12, fill: '#475569' }}
                            />
                            <YAxis
                              allowDecimals={false}
                              tick={{ fontSize: 12, fill: '#475569' }}
                            />
                            <Tooltip />
                            <Legend />
                            <Bar
                              dataKey="transactionCount"
                              name="Jumlah Pembuangan"
                              fill="#0369A1"
                              radius={[4, 4, 0, 0]}
                            />
                            <Bar
                              dataKey="activeReceiptCount"
                              name="Kwitansi Lunas"
                              fill="#0F766E"
                              radius={[4, 4, 0, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                ) : null}

                {/* Rekap Menurut Perusahaan & Jenis Limbah */}
                <div className="grid gap-5 lg:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle>Rekap Menurut Perusahaan Pihak Ketiga</CardTitle>
                      <CardDescription>
                        Volume limbah dan penerimaan kwitansi sah per perusahaan.
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      {recapData.byCompany.length > 0 ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                                <th className="py-2 pr-2">Perusahaan</th>
                                <th className="px-2 py-2 text-right">Transaksi</th>
                                <th className="px-2 py-2 text-right">Volume (L)</th>
                                <th className="py-2 pl-2 text-right">
                                  Penerimaan Kwitansi
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {recapData.byCompany.map((row) => (
                                <tr key={row.companyId}>
                                  <td className="py-2.5 pr-2">
                                    <p className="font-semibold text-slate-900">
                                      {row.companyName}
                                    </p>
                                    <p className="font-mono text-[11px] text-slate-500">
                                      {row.companyCode}
                                    </p>
                                  </td>
                                  <td className="px-2 py-2.5 text-right font-mono tabular-nums">
                                    {row.transactionCount}
                                  </td>
                                  <td className="px-2 py-2.5 text-right font-mono tabular-nums">
                                    {row.totalVolumeLiter.toLocaleString('id-ID')}
                                  </td>
                                  <td className="py-2.5 pl-2 text-right font-mono font-semibold tabular-nums text-slate-900">
                                    {formatRupiah(row.totalRevenueAmount)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="py-6 text-center text-xs text-slate-500">
                          Belum ada transaksi sah pada periode terpilih.
                        </p>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Rekap Menurut Jenis Limbah</CardTitle>
                      <CardDescription>
                        Distribusi pembuangan dan penerimaan per kategori jenis limbah.
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      {recapData.byWasteType.length > 0 ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                                <th className="py-2 pr-2">Jenis Limbah</th>
                                <th className="px-2 py-2 text-right">Transaksi</th>
                                <th className="px-2 py-2 text-right">Volume (L)</th>
                                <th className="py-2 pl-2 text-right">
                                  Penerimaan Kwitansi
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {recapData.byWasteType.map((row) => (
                                <tr key={row.wasteTypeCode}>
                                  <td className="py-2.5 pr-2">
                                    <p className="font-semibold text-slate-900">
                                      {row.wasteTypeName}
                                    </p>
                                    <p className="font-mono text-[11px] text-slate-500">
                                      {row.wasteTypeCode}
                                    </p>
                                  </td>
                                  <td className="px-2 py-2.5 text-right font-mono tabular-nums">
                                    {row.transactionCount}
                                  </td>
                                  <td className="px-2 py-2.5 text-right font-mono tabular-nums">
                                    {row.totalVolumeLiter.toLocaleString('id-ID')}
                                  </td>
                                  <td className="py-2.5 pl-2 text-right font-mono font-semibold tabular-nums text-slate-900">
                                    {formatRupiah(row.totalRevenueAmount)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="py-6 text-center text-xs text-slate-500">
                          Belum ada transaksi sah pada periode terpilih.
                        </p>
                      )}
                    </CardContent>
                  </Card>
                </div>

                {/* Rekap Harian & Bulanan */}
                <div className="grid gap-5 lg:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle>Rekap Penerimaan Harian</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {recapData.dailyRecap.length > 0 ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                                <th className="py-2 pr-2">Tanggal (WIB)</th>
                                <th className="px-2 py-2 text-right">Transaksi</th>
                                <th className="px-2 py-2 text-right">Kwitansi</th>
                                <th className="py-2 pl-2 text-right">Penerimaan</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {recapData.dailyRecap.map((row) => (
                                <tr key={row.date}>
                                  <td className="py-2 pr-2 font-mono font-semibold">
                                    {row.date}
                                  </td>
                                  <td className="px-2 py-2 text-right font-mono">
                                    {row.transactionCount}
                                  </td>
                                  <td className="px-2 py-2 text-right font-mono">
                                    {row.activeReceiptCount}
                                  </td>
                                  <td className="py-2 pl-2 text-right font-mono font-semibold">
                                    {formatRupiah(row.totalRevenueAmount)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="py-6 text-center text-xs text-slate-500">
                          Belum ada data rekap harian.
                        </p>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Laporan Rekap Bulanan</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {recapData.monthlyRecap.length > 0 ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                                <th className="py-2 pr-2">Bulan</th>
                                <th className="px-2 py-2 text-right">Volume (L)</th>
                                <th className="px-2 py-2 text-right">Kwitansi</th>
                                <th className="py-2 pl-2 text-right">Penerimaan</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {recapData.monthlyRecap.map((row) => (
                                <tr key={row.month}>
                                  <td className="py-2 pr-2 font-mono font-semibold">
                                    {row.month}
                                  </td>
                                  <td className="px-2 py-2 text-right font-mono">
                                    {row.totalVolumeLiter.toLocaleString('id-ID')}
                                  </td>
                                  <td className="px-2 py-2 text-right font-mono">
                                    {row.activeReceiptCount}
                                  </td>
                                  <td className="py-2 pl-2 text-right font-mono font-semibold">
                                    {formatRupiah(row.totalRevenueAmount)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="py-6 text-center text-xs text-slate-500">
                          Belum ada data rekap bulanan.
                        </p>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </div>
            ) : null}
          </TabsContent>
        ) : null}
      </Tabs>

      {/* DIALOG 1: CATAT PEMBUANGAN LIMBAH BARU (OPERATOR) */}
      <Dialog open={createDisposalOpen} onOpenChange={setCreateDisposalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Catat Pembuangan Limbah Pihak Ketiga</DialogTitle>
            <DialogDescription>
              Pilih perusahaan dan armada pengangkut. Perhitungan biaya dilakukan otomatis oleh sistem dari konfigurasi tarif resmi (BR-06).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleCreateDisposal(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="disp-company">Perusahaan Pihak Ketiga *</Label>
              <Select
                value={dispCompanyId}
                onValueChange={(val) => {
                  setDispCompanyId(val);
                  setDispVehicleId('NONE');
                }}
              >
                <SelectTrigger id="disp-company">
                  <SelectValue placeholder="Pilih perusahaan terdaftar..." />
                </SelectTrigger>
                <SelectContent>
                  {companySelectList.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.companyCode} — {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="disp-vehicle">Kendaraan Pengangkut</Label>
                <Select value={dispVehicleId} onValueChange={setDispVehicleId}>
                  <SelectTrigger id="disp-vehicle">
                    <SelectValue placeholder="Pilih kendaraan..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Tanpa kendaraan tercatat</SelectItem>
                    {availableVehiclesForSelectedCompany.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.plateNumber}
                        {v.capacityLiter ? ` (${v.capacityLiter} L)` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="disp-waste-type">Jenis Limbah</Label>
                <Select
                  value={dispWasteTypeId}
                  onValueChange={setDispWasteTypeId}
                >
                  <SelectTrigger id="disp-waste-type">
                    <SelectValue placeholder="Pilih jenis limbah..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Belum ditetapkan</SelectItem>
                    {wasteTypes.map((wt) => (
                      <SelectItem key={wt.id} value={wt.id}>
                        {wt.code} — {wt.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="disp-volume">Volume Limbah (Liter) *</Label>
                <Input
                  id="disp-volume"
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  placeholder="Contoh: 5000"
                  value={dispVolumeLiter}
                  onChange={(e) => setDispVolumeLiter(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="disp-origin">Asal Limbah</Label>
                <Input
                  id="disp-origin"
                  placeholder="Contoh: Kawasan Industri / Hotel"
                  value={dispWasteOrigin}
                  onChange={(e) => setDispWasteOrigin(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="disp-notes">Catatan Pemeriksaan Penerimaan</Label>
              <Textarea
                id="disp-notes"
                rows={2}
                placeholder="Catatan tambahan kondisi limbah saat diterima di IPAL..."
                value={dispNotes}
                onChange={(e) => setDispNotes(e.target.value)}
              />
            </div>

            {/* Info Tarif Otomatis Read-Only (BR-06) */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700">
                  Dasar Tarif Otomatis (Read-Only):
                </span>
                <StatusBadge
                  status={activeTariff ? 'AKTIF' : 'MENUNGGU_VALIDASI'}
                />
              </div>
              {activeTariff ? (
                <p className="mt-1 font-mono text-slate-600">
                  {activeTariff.code}: {formatRupiah(activeTariff.baseAmount)} (
                  {activeTariff.calculationBasis ?? 'PER_TRANSAKSI'}) + Pajak{' '}
                  {activeTariff.taxPercent ?? 0}%
                </p>
              ) : (
                <p className="mt-1 text-amber-800">
                  Tarif resmi belum aktif. Transaksi akan disimpan dengan nominal menunggu validasi.
                </p>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateDisposalOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isSubmittingDisposal}>
                {isSubmittingDisposal ? 'Menyimpan...' : 'Simpan Pembuangan'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIALOG 2: RINCIAN TRANSAKSI */}
      <Dialog
        open={Boolean(selectedDisposal)}
        onOpenChange={(open) => {
          if (!open) setSelectedDisposal(null);
        }}
      >
        <DialogContent className="max-w-xl">
          {selectedDisposal ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 font-mono">
                  <span>{selectedDisposal.transactionCode}</span>
                  <StatusBadge status={selectedDisposal.status} />
                  <StatusBadge status={selectedDisposal.paymentStatus} />
                </DialogTitle>
                <DialogDescription>
                  Dicatat pada {formatWibDateTime(selectedDisposal.disposedAt)}{' '}
                  oleh {selectedDisposal.createdByRel?.fullName ?? 'Operator'}.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 text-xs">
                <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-2">
                  <div>
                    <p className="font-semibold text-slate-500 uppercase">
                      Perusahaan
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900">
                      {selectedDisposal.thirdPartyCompanyRel.name}
                    </p>
                    <p className="font-mono text-slate-600">
                      {selectedDisposal.thirdPartyCompanyRel.companyCode}
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-500 uppercase">
                      Kendaraan &amp; Volume
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                      {selectedDisposal.companyVehicleRel?.plateNumber ??
                        'Tanpa kendaraan'}
                    </p>
                    <p className="font-mono text-slate-600">
                      Volume:{' '}
                      {selectedDisposal.volumeLiter !== null
                        ? `${selectedDisposal.volumeLiter.toLocaleString('id-ID')} Liter`
                        : '-'}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 p-3.5">
                  <p className="font-semibold text-slate-500 uppercase">
                    Perhitungan Biaya (BigInt Snapshot)
                  </p>
                  {selectedDisposal.totalAmount !== null ? (
                    <div className="mt-2 space-y-1 font-mono">
                      <div className="flex justify-between">
                        <span>Biaya Dasar:</span>
                        <span>{formatRupiah(selectedDisposal.baseAmount)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Pajak:</span>
                        <span>{formatRupiah(selectedDisposal.taxAmount)}</span>
                      </div>
                      <div className="flex justify-between border-t border-slate-200 pt-1 text-sm font-bold text-sky-900">
                        <span>Total Bayar:</span>
                        <span>{formatRupiah(selectedDisposal.totalAmount)}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 flex items-center gap-2">
                      <StatusBadge status="MENUNGGU_VALIDASI" />
                      <span className="text-slate-600">
                        Menunggu tarif resmi diaktifkan Admin Sistem.
                      </span>
                    </div>
                  )}
                </div>

                {selectedDisposal.status === 'BATAL' ? (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-rose-900">
                    <p className="font-bold">Riwayat Pembatalan (FR-LPK-04)</p>
                    <p className="mt-1">
                      <strong>Alasan:</strong>{' '}
                      {selectedDisposal.cancelReason ?? '-'}
                    </p>
                    <p className="mt-0.5">
                      <strong>Disetujui Pengawas:</strong>{' '}
                      {selectedDisposal.cancelApprovedByRel?.fullName ?? '-'}
                    </p>
                  </div>
                ) : null}

                {selectedDisposal.receiptsWasteDisposalId.length > 0 ? (
                  <div className="rounded-xl border border-slate-200 p-3.5">
                    <p className="mb-2 font-semibold text-slate-500 uppercase">
                      Riwayat Kwitansi Terkait
                    </p>
                    <div className="space-y-2">
                      {selectedDisposal.receiptsWasteDisposalId.map((rec) => (
                        <div
                          key={rec.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                        >
                          <div>
                            <span className="font-mono font-bold text-slate-900">
                              {rec.receiptNumber}
                            </span>{' '}
                            <StatusBadge status={rec.status} />
                            <p className="font-mono text-[11px] text-slate-500">
                              Cetak ulang: {rec.reprintCount}x •{' '}
                              {formatRupiah(rec.totalAmount)}
                            </p>
                          </div>
                          {canPrintReceipt ? (
                            <Button asChild variant="outline" size="sm">
                              <Link
                                href={`/limbah-pihak-ketiga/kwitansi/${rec.id}`}
                              >
                                <Printer className="h-3.5 w-3.5" />
                                <span>Lihat Lembar</span>
                              </Link>
                            </Button>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* DIALOG 3: PEMBATALAN TRANSAKSI + PERSETUJUAN PENGAWAS (FR-LPK-04) */}
      <Dialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              Batalkan Transaksi {cancelTarget?.transactionCode}
            </DialogTitle>
            <DialogDescription>
              Sesuai FR-LPK-04 &amp; BR-12, pembatalan transaksi dan kwitansi wajib disertai alasan jelas serta persetujuan Pengawas. Transaksi batal otomatis dikeluarkan dari rekap.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleCancelDisposal(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cancel-approver">
                Pengawas Penyetuju Pembatalan *
              </Label>
              <Select
                value={cancelApproverId}
                onValueChange={setCancelApproverId}
              >
                <SelectTrigger id="cancel-approver">
                  <SelectValue placeholder="Pilih Pengawas aktif..." />
                </SelectTrigger>
                <SelectContent>
                  {supervisors.map((sup) => (
                    <SelectItem key={sup.id} value={sup.id}>
                      {sup.fullName} (@{sup.username})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cancel-reason">
                Alasan Pembatalan (Min. 5 Karakter) *
              </Label>
              <Textarea
                id="cancel-reason"
                rows={3}
                required
                minLength={5}
                placeholder="Jelaskan alasan pembatalan transaksi dan kwitansi..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCancelTarget(null)}
              >
                Tutup
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={
                  isCancelling ||
                  cancelReason.trim().length < 5 ||
                  !cancelApproverId
                }
              >
                {isCancelling ? 'Membatalkan...' : 'Konfirmasi Batalkan'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIALOG 4: TAMBAH PERUSAHAAN PIHAK KETIGA */}
      <Dialog open={createCompanyOpen} onOpenChange={setCreateCompanyOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Perusahaan Pihak Ketiga</DialogTitle>
            <DialogDescription>
              Daftarkan perusahaan swasta/pihak ketiga sebagai data referensi pembuangan limbah.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateCompany(e)} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="comp-code">Kode Perusahaan *</Label>
              <Input
                id="comp-code"
                required
                placeholder="Contoh: PTK-002"
                value={compCode}
                onChange={(e) => setCompCode(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="comp-name">Nama Perusahaan *</Label>
              <Input
                id="comp-name"
                required
                placeholder="Nama lengkap perusahaan"
                value={compName}
                onChange={(e) => setCompName(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="comp-contact">Narahubung</Label>
                <Input
                  id="comp-contact"
                  placeholder="Nama PIC"
                  value={compContact}
                  onChange={(e) => setCompContact(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="comp-phone">Nomor Telepon</Label>
                <Input
                  id="comp-phone"
                  placeholder="08xx-xxxx-xxxx"
                  value={compPhone}
                  onChange={(e) => setCompPhone(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="comp-addr">Alamat Perusahaan</Label>
              <Textarea
                id="comp-addr"
                rows={2}
                value={compAddress}
                onChange={(e) => setCompAddress(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateCompanyOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isSubmittingCompany}>
                {isSubmittingCompany ? 'Menyimpan...' : 'Simpan Perusahaan'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIALOG 5: KELOLA KENDARAAN PERUSAHAAN */}
      <Dialog
        open={Boolean(vehicleModalCompany)}
        onOpenChange={(open) => {
          if (!open) setVehicleModalCompany(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Armada Kendaraan — {vehicleModalCompany?.name}
            </DialogTitle>
            <DialogDescription>
              Kode perusahaan: {vehicleModalCompany?.companyCode}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {canManageCompanies ? (
              <form
                onSubmit={(e) => void handleCreateVehicle(e)}
                className="grid gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-12"
              >
                <div className="sm:col-span-4">
                  <Input
                    required
                    aria-label="Nomor polisi kendaraan baru"
                    placeholder="No. Polisi (BG ...)"
                    value={newPlateNumber}
                    onChange={(e) => setNewPlateNumber(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-4">
                  <Input
                    aria-label="Jenis kendaraan"
                    placeholder="Jenis (Truk Tangki)"
                    value={newVehicleType}
                    onChange={(e) => setNewVehicleType(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-4">
                  <Input
                    type="number"
                    min="1"
                    aria-label="Kapasitas liter"
                    placeholder="Kapasitas (L)"
                    value={newCapacityLiter}
                    onChange={(e) => setNewCapacityLiter(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-12 flex justify-end">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isSubmittingVehicle}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>
                      {isSubmittingVehicle
                        ? 'Menambahkan...'
                        : 'Tambah Kendaraan'}
                    </span>
                  </Button>
                </div>
              </form>
            ) : null}

            <div className="max-h-64 space-y-2 overflow-y-auto">
              {vehicleLoading ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  Memuat daftar kendaraan...
                </p>
              ) : vehicleList.length > 0 ? (
                vehicleList.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-mono text-sm font-bold text-slate-900">
                        {v.plateNumber}
                      </p>
                      <p className="text-slate-500">
                        {v.vehicleType ?? 'Kendaraan Tangki'}
                        {v.capacityLiter
                          ? ` • ${Number(v.capacityLiter).toLocaleString('id-ID')} L`
                          : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        status={v.isActive ? 'AKTIF' : 'NONAKTIF'}
                      />
                      {canManageCompanies ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void handleToggleVehicleActive(v)}
                        >
                          <span>
                            {v.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                          </span>
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))
              ) : (
                <p className="py-4 text-center text-xs text-slate-500">
                  Belum ada kendaraan terdaftar untuk perusahaan ini.
                </p>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* DIALOG 6: TAMBAH / UBAH KONFIGURASI TARIF (ADMIN) */}
      <Dialog open={tariffDialogOpen} onOpenChange={setTariffDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingTariff
                ? `Ubah Konfigurasi Tarif ${editingTariff.code}`
                : 'Tambah Konfigurasi Tarif'}
            </DialogTitle>
            <DialogDescription>
              Jangan mengarang angka tarif produksi tanpa dokumen resmi perusahaan. Gunakan status MENUNGGU_VALIDASI bila belum ada dokumen resmi.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleSaveTariff(e)} className="space-y-3.5">
            {!editingTariff ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="tf-code">Kode Tarif *</Label>
                  <Input
                    id="tf-code"
                    required
                    placeholder="TARIF-PTK-RESMI"
                    value={tfCode}
                    onChange={(e) => setTfCode(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tf-service">Jenis Layanan *</Label>
                  <Select
                    value={tfServiceType}
                    onValueChange={setTfServiceType}
                  >
                    <SelectTrigger id="tf-service">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PIHAK_KETIGA">PIHAK_KETIGA</SelectItem>
                      <SelectItem value="L2T2">L2T2</SelectItem>
                      <SelectItem value="L2T3">L2T3</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="tf-name">Nama Konfigurasi Tarif *</Label>
              <Input
                id="tf-name"
                required
                value={tfName}
                onChange={(e) => setTfName(e.target.value)}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="tf-basis">Dasar Perhitungan</Label>
                <Select value={tfBasis} onValueChange={setTfBasis}>
                  <SelectTrigger id="tf-basis">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PER_TRANSAKSI">PER_TRANSAKSI</SelectItem>
                    <SelectItem value="PER_RITASE">PER_RITASE</SelectItem>
                    <SelectItem value="PER_M3">PER_M3 (per 1.000 L)</SelectItem>
                    <SelectItem value="PER_LITER">PER_LITER</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tf-base-amount">Tarif Dasar (Rp Bulat)</Label>
                <Input
                  id="tf-base-amount"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Kosong bila belum resmi"
                  value={tfBaseAmount}
                  onChange={(e) => setTfBaseAmount(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tf-tax">Pajak (%)</Label>
                <Input
                  id="tf-tax"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  placeholder="0"
                  value={tfTaxPercent}
                  onChange={(e) => setTfTaxPercent(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="tf-status">Status Tarif *</Label>
                <Select
                  value={tfStatus}
                  onValueChange={(v) =>
                    setTfStatus(
                      v as 'MENUNGGU_VALIDASI' | 'AKTIF' | 'NONAKTIF'
                    )
                  }
                >
                  <SelectTrigger id="tf-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MENUNGGU_VALIDASI">
                      MENUNGGU_VALIDASI
                    </SelectItem>
                    <SelectItem value="AKTIF">AKTIF</SelectItem>
                    <SelectItem value="NONAKTIF">NONAKTIF</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tf-from">Mulai Berlaku</Label>
                <Input
                  id="tf-from"
                  type="date"
                  value={tfEffectiveFrom}
                  onChange={(e) => setTfEffectiveFrom(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tf-to">Akhir Berlaku</Label>
                <Input
                  id="tf-to"
                  type="date"
                  value={tfEffectiveTo}
                  onChange={(e) => setTfEffectiveTo(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tf-doc">Nomor / Nama Dokumen Resmi</Label>
              <Input
                id="tf-doc"
                placeholder="Contoh: SK Direksi Perumda Tirta Musi No. ..."
                value={tfSourceDoc}
                onChange={(e) => setTfSourceDoc(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setTariffDialogOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isSubmittingTariff}>
                {isSubmittingTariff ? 'Menyimpan...' : 'Simpan Konfigurasi'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
