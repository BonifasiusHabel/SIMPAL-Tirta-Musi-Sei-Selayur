# AGENTS.md — Aturan Always-On Workspace SIMPAL Perumda Tirta Musi

Aturan lengkap proyek berada pada `doc/AGENTS.md` (wajib dibaca bersama `doc/TASKS.md`, `doc/DESIGN.md`, `design-system/simpal-tirta-musi/MASTER.md`, `doc/DATABASE.md`, dan `doc/API.md`). Ringkasan aturan wajib di setiap sesi:

## 1. Skill Workspace Wajib (`.agents/skills/`)
- Sebelum membangun atau mengubah UI/komponen, baca `.agents/skills/ui-ux-pro-max/SKILL.md`, `.agents/skills/ui-styling/SKILL.md`, `.agents/skills/awesome-shadcn-simpal/SKILL.md`, serta `design-system/simpal-tirta-musi/MASTER.md`.
- Sebelum menulis API, query Prisma, migrasi SQL Server, atau pengujian, baca `.agents/skills/simpal-sqlserver-nextjs/SKILL.md`.

## 2. Guardrails Stack & Keamanan (Tidak Boleh Dilanggar)
- Stack terkunci: Next.js 15 App Router + Route Handlers (`/api/*`) di root repo, TypeScript, Tailwind CSS, shadcn/ui, `@tanstack/react-table`, `recharts`, `sonner`, `lucide-react` (tanpa emoji sebagai ikon), Zod, `bcryptjs`, sesi server kustom `user_sessions` (cookie `ipal_session` + Bearer, tanpa NextAuth), Prisma 6 + Microsoft SQL Server (`NEWSEQUENTIALID()`, `NoAction`), `$executeRaw` untuk kolom `geography`, MapLibre GL JS, ExcelJS, `pdfkit`, `@media print`, IndexedDB (`idb` + `clientDraftId`), dan Vitest.
- Jangan pernah mengembalikan `passwordHash` di respons API; konversi `BigInt`/`Decimal` lewat `src/lib/api-response.ts`; simpan upload di `FILE_STORAGE_PATH` (bukan `public/`); catat `audit_logs` dalam `prisma.$transaction`; SCADA mutlak read-only; jangan mengarang tarif/pajak/SLA/periode L2T/parameter SCADA (gunakan status `MENUNGGU_VALIDASI`).

## 3. Gerbang Selesai & Auto Commit-Push (Masa Prototipe Sementara)
Setelah perubahan selesai dan **seluruh 4 gerbang wajib lulus**:
1. `npm run typecheck` (0 galat)
2. `npm run lint` (0 peringatan & 0 galat)
3. `npm run test` (seluruh test case `TC-*` terkait lulus di SQL Server)
4. `npm run build` (build produksi bersih)

Agent **wajib** melanjutkan langkah *handoff* berikut sebelum menutup laporan:
1. Centang `[x]` item yang selesai di `doc/TASKS.md` dan perbarui status uji di `doc/TEST-PLAN-UAT.md`.
2. Jalankan `git status` dan pastikan **tidak ada** `.env`, `.env.local`, berkas rahasia, atau data pribadi asli yang ikut ter-stage.
3. Cek nomor versi terakhir via `git log -n 5 --oneline`, lalu jalankan:
   ```powershell
   git add -A
   git commit -m "version 0.abcde: deskripsi perubahan"
   git push origin <branch-aktif>
   ```
   *(Gunakan branch aktif saat ini — contoh `prototype` — dengan 5 digit angka versi naik berurutan, mis. `version 0.00020`, `version 0.00030`, atau `version 0.00021` untuk perbaikan kecil. Aturan auto-commit ini khusus masa pengembangan prototipe sementara.)*
