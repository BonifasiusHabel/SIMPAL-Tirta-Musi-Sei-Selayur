---
name: simpal-sqlserver-nextjs
description: >-
  Technical execution runbook for SIMPAL's locked stack: Next.js 15 App Router +
  Route Handlers, Prisma 6 + Microsoft SQL Server (NEWSEQUENTIALID, NoAction,
  filtered unique indexes, BigInt serialization, $executeRaw geography), custom
  user_sessions auth, RBAC + PII masking, pdfkit, ExcelJS, IndexedDB offline
  queue, and Vitest. Use before writing backend API, Prisma queries, migrations,
  or tests in SIMPAL.
---

# SIMPAL Technical Runbook (Next.js 15 + Prisma 6 + SQL Server)

Prevent recurring stack pitfalls across all 10 execution sessions (`0A`–`6`).

## 1. SQL Server + Prisma Guardrails
- **Relations:** Every `@relation` in `prisma/schema.prisma` MUST declare `onDelete: NoAction, onUpdate: NoAction` to prevent SQL Server *multiple cascade paths* migration errors.
- **Primary Keys:** Use `@default(dbgenerated("NEWSEQUENTIALID()")) @db.UniqueIdentifier` to avoid clustered index fragmentation.
- **Filtered Unique Indexes:** SQL Server rejects multiple `NULL`s on standard `UNIQUE`. Keep `UQ_users_email_not_null` (`WHERE email IS NOT NULL`) and `UQ_receipts_active_waste_disposal` (`WHERE status = N'AKTIF'`) in SQL migrations—never replace with Prisma `@unique`.
- **BigInt & Decimal Serialization:** Prisma returns `BigInt` (`baseAmount`, `taxAmount`, `totalAmount`, `fileSizeBytes`) and `Decimal` (`latitude`, `longitude`, `volumeLiter`). Always return JSON through `src/lib/api-response.ts` so `BigInt` never crashes `JSON.stringify`.
- **Money Math:** Never use JS `number` floats for rupiah arithmetic. Compute tariff base, tax, and total with `BigInt` integer math (or scaled integer basis points for tax percentages).
- **Spatial `geography` Columns:** `customers.location`, `manholes.location`, and `pipe_segments.geometry` are `Unsupported("geography")`. Write coordinates via Prisma (`latitude`, `longitude` as `Decimal(10,7)`) then update the `geography` column via `$executeRaw` (`geography::STGeomFromText('POINT(' + lng + ' ' + lat + ')', 4326)`) inside the same `prisma.$transaction`. Never return raw `geography` binaries from APIs—return lat/lng or GeoJSON.

## 2. Custom Server Sessions, RBAC & PII
- **No NextAuth:** Sessions live in `user_sessions`, signed with `SESSION_SECRET` in HTTP-only cookie `ipal_session` (plus Bearer token support for Flutter/adapter).
- **No `passwordHash` Leaks:** Every Prisma query on `users` MUST use an explicit `select` omitting `passwordHash`.
- **Instant Revocation:** Deactivating a user or changing `roleCode` MUST immediately set `revokedAt = new Date()` on all active `user_sessions` for that user inside `prisma.$transaction`.
- **PII Masking (`src/lib/pii.ts`):** Mask `identityNumber`, `phoneNumber`, and detailed `address` on list, detail, map GeoJSON, and Excel/PDF exports for roles without PII permission. Log all `EXPORT` actions to `audit_logs`.
- **Protected Attachments:** Store uploaded files in `FILE_STORAGE_PATH` (never `public/`). Serve exclusively through `GET /api/attachments/{id}` after checking entity RBAC.

## 3. Domain Safety Rules
- **Unvalidated Configs:** Never hardcode tariffs, tax %, L2T2/L2T3 definitions/periods, complaint SLA hours, or SCADA thresholds. Read from `tariff_configs`, `system_settings`, `complaint_categories`, `scada_points`; when still `MENUNGGU_VALIDASI` or `null`, surface the waiting-validation badge cleanly.
- **SCADA Read-Only:** Never add any endpoint, mutation, or UI button that writes to or controls pumps, valves, or SCADA equipment.
- **Backup/Restore Jobs:** `POST /api/backups` and `POST /api/backups/{id}/restore` enqueue/track jobs in `backup_logs` (`DIANTREKAN` → `BERHASIL`/`GAGAL`) executed by infrastructure scheduler/CLI—never run synchronous `BACKUP DATABASE`/`RESTORE DATABASE` inside HTTP Route Handlers.
- **Offline Queue Idempotency:** Store offline field drafts & photo `Blob`s in IndexedDB (`idb`) with a UUID `clientDraftId` so retries after network drops or `401` re-auth never create duplicate rows.

## 4. Mandatory Verification Gate per Session
Before marking any item `[x]` in `doc/TASKS.md` or committing:
1. `npm run typecheck` (0 errors)
2. `npm run lint` (0 warnings/errors)
3. `npm run test` (Vitest passing all `TC-*` for the session against SQL Server)
4. `npm run build` (clean Next.js production build)
5. Commit & push to active prototype branch using `"version 0.abcde: deskripsi perubahan"` after confirming `.env` is excluded in `git status`.
