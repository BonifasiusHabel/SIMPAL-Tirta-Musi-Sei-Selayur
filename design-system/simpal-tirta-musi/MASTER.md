# Design System Master File — SIMPAL Perumda Tirta Musi

> **LOGIC:** When building or refining any UI page/component, first check `design-system/simpal-tirta-musi/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> Otherwise, strictly follow this Master file together with `doc/DESIGN.md`, `.agents/skills/ui-ux-pro-max`, and `.agents/skills/awesome-shadcn-simpal`.

---

**Project:** SIMPAL Tirta Musi (Sistem Informasi IPAL — Perumda Tirta Musi Palembang)
**Updated:** 2026-12-23 (curated from `ui-ux-pro-max` GIS/Operations Dashboard reasoning + Tirta Musi aquatic brand identity)
**Category:** Water Utility Operations & GIS/SCADA Internal Command Platform
**Token files:** `design-system/simpal-tirta-musi/tokens.json` & `design-system/simpal-tirta-musi/tokens.css`
**Design Dials:** Variance 5/10 (Balanced / Modern Executive) | Motion 4/10 (Subtle Purposeful Transitions) | Density 7/10 (Operational Dashboard)

---

## 1. Visual Identity & Color Architecture

SIMPAL menggunakan identitas visual **Executive Water-Utility Command Center**: kontras jernih, permukaan bersih berlapis, aksen biru laut/teal Perumda Tirta Musi, serta *sidebar* gelap elegan (`#0B192C`) untuk memisahkan navigasi dari ruang kerja data yang terang.

| Role | Hex | Tailwind Equivalent | CSS Variable | Usage |
|------|-----|---------------------|--------------|-------|
| **Brand Navy (Shell/Hero)** | `#0B192C` | custom / `slate-950` | `--color-shell` | Desktop sidebar background, split-screen login hero base |
| **Brand Navy Elevated** | `#132A46` | custom | `--color-shell-elevated` | Active/hover surface inside dark sidebar |
| **Primary (Tirta Musi Blue)** | `#0369A1` | `sky-700` | `--color-primary` | Primary CTA buttons, active links, focus rings, brand badge |
| **Primary Hover** | `#075985` | `sky-800` | `--color-primary-hover` | Button hover states |
| **Secondary (Aquatic Teal)** | `#0F766E` | `teal-700` | `--color-secondary` | SCADA normal accent, secondary operational highlights, map accents |
| **Primary Soft Surface** | `#E0F2FE` | `sky-100` | `--color-primary-soft` | Icon badges, active filter pills, subtle highlights |
| **Canvas Background** | `#F1F5F9` | `slate-100` / `#F4F7FA` | `--color-background` | Main app workspace canvas (creates crisp contrast against white cards) |
| **Card Surface** | `#FFFFFF` | `white` | `--color-card` | KPI cards, tables, forms, detail panels |
| **Subtle Surface** | `#F8FAFC` | `slate-50` | `--color-muted` | Table headers, secondary summary blocks, inset fields |
| **Foreground Text** | `#0F172A` | `slate-900` | `--color-foreground` | Primary headings & table values (contrast >15:1) |
| **Secondary Text** | `#475569` | `slate-600` | `--color-muted-foreground` | Descriptions, metadata, table labels (contrast >6.5:1) |
| **Border** | `#E2E8F0` | `slate-200` | `--color-border` | Card borders, dividers |
| **Border Strong** | `#CBD5E1` | `slate-300` | `--color-border-strong` | Input borders, interactive outlines |
| **Warning / Validation** | `#D97706` | `amber-600` | `--color-warning` | `MENUNGGU_VALIDASI`, overdue indicators, pending confirmations |
| **Success** | `#059669` | `emerald-600` | `--color-success` | `SELESAI`, `AKTIF`, `LUNAS`, `NORMAL` |
| **Destructive / Critical** | `#E11D48` | `rose-600` | `--color-destructive` | `BATAL`, `DARURAT`, `DI_LUAR_BATAS`, `GANGGUAN`, destructive actions |

---

## 2. Typography (Loaded via `next/font/google`)

**NEVER** rely on unimported font strings. Always load all 3 font families in `src/app/layout.tsx` via `next/font/google` and attach CSS variables (`--font-heading`, `--font-sans`, `--font-mono`) on `<html>`:

- **Heading (`--font-heading`):** `Plus Jakarta Sans` (weights `500, 600, 700`) — crisp geometric modern headings with `-0.02em` tracking.
- **Body (`--font-sans`):** `Inter` (weights `400, 500, 600`) — high legibility in dense operational tables and forms.
- **Data / Code / KPI (`--font-mono`):** `JetBrains Mono` (weights `400, 500, 600`) — `tabular-nums` for KPI figures, currency (`Rp`), codes (`PLG-001`, `KW-2026-001`, `MH-001`), coordinates, and SCADA readings.

### Type Scale
| Element | Classes |
|---|---|
| Page Title (H1) | `font-heading text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900` |
| Section Title (H2) | `font-heading text-lg font-semibold tracking-tight text-slate-900` |
| Card Title (H3) | `font-heading text-base font-semibold text-slate-900` |
| KPI Figure | `font-mono text-3xl font-bold tracking-tight tabular-nums text-slate-900` |
| Body / Table Cell | `text-sm text-slate-700 leading-relaxed` |
| Table Header / Micro-label | `text-xs font-semibold uppercase tracking-wider text-slate-500` |

---

## 3. Elevation, Radius & Layout Patterns

- **Cards & Panels:** `rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06),0_1px_2px_rgba(15,23,42,0.04)]`
- **Interactive Hover Card:** `transition-all duration-200 hover:border-sky-300/80 hover:shadow-[0_6px_16px_rgba(3,105,161,0.08)]` (no jarring vertical jumps on dense tables)
- **App Shell (`src/app/(app)/layout.tsx`):**
  - **Desktop (`lg:`):** Fixed left dark-navy sidebar (`w-64 bg-[#0B192C] text-slate-200`) with brand mark, grouped Indonesian navigation by role, and compact user/role footer + sticky top bar (`h-16 bg-white/95 backdrop-blur border-b border-slate-200`) with breadcrumb, global quick search trigger, notification bell badge, and account menu.
  - **Mobile (`<lg`):** Clean top header (`h-14`) + slide-over navigation drawer (`Sheet`) + fixed bottom tab bar (4–5 core icons with ≥44×44px touch targets; tasks-first for `PETUGAS_L2T` & `SURVEYOR`).
- **Split-Screen Editorial Login (`/login`):**
  - Left 7 cols (`lg:`): Deep aquatic gradient (`from-[#081629] via-[#0C2947] to-[#0369A1]`) with subtle SVG contour/water grid backdrop, Tirta Musi institutional badge, bold heading, and 3 operational trust pillars.
  - Right 5 cols: Clean elevated form card with clear focus rings, show/hide password, and helpful error/lockout callouts.

---

## 4. Forbidden Anti-Patterns (Must Avoid)

- ❌ Flat unstyled white box floating in empty gray (`bg-slate-50`) without visual hierarchy or brand atmosphere.
- ❌ Unloaded Google Fonts falling back silently to default Windows `Segoe UI`.
- ❌ Emojis as UI icons (always use `lucide-react` SVG icons with consistent `strokeWidth={1.75}`).
- ❌ Color-only status indicators (always include readable Indonesian status label text).
- ❌ Heavy blur/glass overlays directly on top of MapLibre map tiles.
- ❌ Horizontal overflow on mobile (`375px` / `390px`) or touch targets smaller than `44×44px`.
- ❌ Missing loading skeletons, empty states, or error retry states on tables/dashboards.

---

## 5. Pre-Delivery Visual Quality Checklist

- [ ] `Plus Jakarta Sans`, `Inter`, and `JetBrains Mono` loaded via `next/font/google` and visible in computed styles.
- [ ] Consistent dark-navy App Shell sidebar (desktop) + responsive bottom nav/drawer (mobile) across all internal pages.
- [ ] All KPI values, document codes, currency (`Rp`), and SCADA numbers use `font-mono tabular-nums`.
- [ ] All 5 semantic status badge groups match `doc/DESIGN.md` with readable text labels.
- [ ] `cursor-pointer` on all clickable elements; visible `focus-visible` ring; `prefers-reduced-motion` respected.
- [ ] Verified clean layout at `375px`, `768px`, `1024px`, and `1440px` without clipping or horizontal scroll.
