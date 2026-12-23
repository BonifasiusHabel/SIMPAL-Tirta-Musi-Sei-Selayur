---
name: awesome-shadcn-simpal
description: >-
  Curated shadcn/ui component patterns and ecosystem recipes (sourced from
  birobirobiro/awesome-shadcn-ui) specifically mapped to SIMPAL Perumda Tirta
  Musi modules: App Shell sidebar, TanStack DataTable, Recharts operational
  charts, Sonner toasts, date range pickers, photo/file uploaders, timelines,
  confirmation dialogs, and MapLibre map overlays. Use whenever building or
  refining React/Next.js UI components in SIMPAL.
---

# Awesome shadcn/ui Patterns for SIMPAL

Curated component architecture derived from `birobirobiro/awesome-shadcn-ui`, tailored for SIMPAL's Next.js 15 + Tailwind CSS + Radix UI + shadcn/ui stack. Always pair with `.agents/skills/ui-ux-pro-max` and `design-system/simpal-tirta-musi/MASTER.md`.

## Module-to-Component Blueprint

| SIMPAL Need | Recommended Pattern / Package | Reference Inspiration (`awesome-shadcn-ui`) | Implementation Rule |
|---|---|---|---|
| **App Shell & Navigation** | Collapsible dark-navy/slate Desktop Sidebar + Sticky Glass Header + Mobile Bottom Nav (≤5 items) + Drawer (`Sheet`) | `shadcn-ui-sidebar`, `shadcn-admin` | Role-filtered nav items from `src/lib/rbac.ts`; active item has left indicator + `sky-500/15` tint; mobile bottom nav prioritizes field tasks for `PETUGAS_L2T` and `SURVEYOR`. |
| **Filterable Server DataTable** | `@tanstack/react-table` + shadcn `Table` | `shadcn-table-v2` (`sadmann7/shadcn-table`), `niko-table` | Server-driven `page`, `pageSize`, `search`, `sort`, `status`, `dateFrom`, `dateTo`. Include filter toolbar with active filter chips, skeleton rows during fetch, illustrated empty state, and error retry banner. |
| **KPI Bento Cards & Charts** | `recharts` + shadcn Chart container | `shadcn-admin`, `linked-chart` | Use `font-mono tabular-nums` for KPI values (`text-3xl font-bold`), delta badges, and clean tooltips. Never rely on color alone — always include axis labels, legends, and text values. |
| **Date & Period Filtering** | Preset Date Range Picker (`Hari Ini`, `7 Hari`, `Bulan Ini`, `Kustom`) | `date-range-picker-for-shadcn`, `shadcn-date-picker` | Always display dates in Indonesian (`id-ID`) and `Asia/Jakarta` (WIB). |
| **Reasoned Cancel / Void Dialogs** | Confirmation Dialog with mandatory reason textarea (Zod `min(5)`) | `confirm-dialog`, `credenza` (responsive dialog/drawer) | Never hard-delete operational rows. Dialog shows exact entity code (e.g., `KW-2026-001`), requires reason, and disables submit until valid. |
| **Photo & Document Upload** | Dropzone + Mobile Camera Capture + Image Preview Grid | `file-uploader` (`sadmann7/file-uploader`), `capture-photo` | Enforce `FILE_MAX_SIZE_MB` & allowed MIME types client + server. Load previews exclusively via authenticated `GET /api/attachments/{id}`. Support offline `Blob` queueing in IndexedDB (`idb`). |
| **Action History / Audit Timeline** | Vertical Timeline with actor avatar initials, timestamp (WIB), and before/after badges | `shadcn-timeline` | Use for `complaint_actions`, `manhole_updates`, `asset_maintenance_logs`, and `audit_logs` detail drawer. |
| **Toast & Async Feedback** | `sonner` Toaster + Stateful submit buttons | `sonner`, `stateful-button` | Every mutation shows loading spinner on button, toast confirmation on success, and inline field errors (`details[]`) on 400/422. |
| **MapLibre GIS Overlay Controls** | Floating solid-surface control card + Slide-over Detail Drawer (`Sheet`) | `shadcn-map` layout principles (applied to **MapLibre GL JS**) | Do **not** use heavy translucent glass over map tiles (hurts legibility). Use crisp `bg-white border border-slate-200 shadow-lg` floating panels and keep map attribution visible. |
| **Print Receipts & Reports** | Dedicated `@media print` Receipt View + Backend `pdfkit` Report Export | `billui` layout clarity | Mark unvalidated templates with subtle banner `CONTOH - MENUNGGU VALIDASI` and stamp `SALINAN` when `reprintCount > 0`. |

## Visual Craft Standards (Anti-Boring Rules)

1. **No flat white boxes floating in empty gray:** Structure pages with a clear hierarchy:
   - **Page Header Strip:** Breadcrumb + H1 (`Plus Jakarta Sans`, `tracking-tight`) + short Indonesian subtitle + right-aligned primary toolbar CTA.
   - **KPI / Summary Strip:** 3–4 compact stat cards with subtle top accent or icon container (`bg-sky-50 text-sky-700 ring-1 ring-sky-200/70`), monospace tabular numbers, and contextual sub-label.
   - **Primary Surface:** Crisp `rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)]` container for tables, forms, or split detail panels.
2. **Split-Screen Editorial Login (`/login`):**
   - Desktop (`lg:grid-cols-12`): Left 7 columns brand hero panel (`bg-gradient-to-br from-[#0B192C] via-[#0F2D4A] to-[#0369A1]`) with subtle geometric wave/grid SVG pattern, Perumda Tirta Musi identity, and 3 operational highlights (6 area terpadu, RBAC & audit log, SCADA read-only). Right 5 columns crisp login form card.
   - Mobile: Compact branded header banner above the login card.
3. **Typography Discipline:**
   - Load `Plus Jakarta Sans` (`--font-heading`), `Inter` (`--font-sans`), and `JetBrains Mono` (`--font-mono`) via `next/font/google` in `src/app/layout.tsx`.
   - Use `font-mono tabular-nums` for all codes (`PLG-`, `L2T-`, `KW-`, `MH-`), currency (`Rp`), coordinates, and SCADA readings.
4. **Accessible Touch & Keyboard Polish:**
   - Interactive controls ≥44×44px on mobile, `cursor-pointer` on all clickable elements, visible `focus-visible:ring-2 focus-visible:ring-sky-600`, and `prefers-reduced-motion` respected.
