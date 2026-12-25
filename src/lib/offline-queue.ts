import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export const OFFLINE_DB_NAME = 'simpal-offline-db';
export const OFFLINE_DB_VERSION = 1;
export const OFFLINE_STORE_NAME = 'field_drafts';

export type OfflineDraftModule = 'SCHEDULE_STATUS' | 'SURVEY';

export type OfflineSyncStatus =
  | 'TERSIMPAN_LOKAL'
  | 'MENGIRIM_ULANG'
  | 'PERLU_MASUK_ULANG'
  | 'GAGAL_KIRIM';

export const OFFLINE_SYNC_LABELS: Record<OfflineSyncStatus, string> = {
  TERSIMPAN_LOKAL: 'Tersimpan lokal (offline)',
  MENGIRIM_ULANG: 'Mengirim ulang...',
  PERLU_MASUK_ULANG: 'Perlu masuk ulang',
  GAGAL_KIRIM: 'Gagal kirim (coba lagi)',
};

export interface OfflinePhotoBlobItem {
  id: string;
  fileName: string;
  mimeType: string;
  blob?: Blob;
  bytes?: ArrayBuffer;
  sizeBytes: number;
  entityType: 'SCHEDULE' | 'SURVEY';
  entityId: string;
  uploadedAttachmentId?: string;
}

export interface OfflineFieldDraft {
  /**
   * UUID v4 idempotency key yang wajib dikirim ke server agar retry parsial tidak menggandakan data.
   */
  clientDraftId: string;
  module: OfflineDraftModule;
  targetEntityId: string;
  entityCode: string;
  endpoint: string;
  method: 'POST' | 'PATCH';
  payload: Record<string, unknown>;
  photos: OfflinePhotoBlobItem[];
  /**
   * ID entitas di server setelah pembuatan berhasil (dipakai untuk mengikat foto pada POST /api/surveys baru).
   */
  serverEntityId?: string;
  syncStatus: OfflineSyncStatus;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

interface SimpalOfflineDb extends DBSchema {
  field_drafts: {
    key: string;
    value: OfflineFieldDraft;
    indexes: {
      'by-module': OfflineDraftModule;
      'by-target': string;
      'by-updated': string;
    };
  };
}

let dbPromise: Promise<IDBPDatabase<SimpalOfflineDb>> | null = null;

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getOfflineDb(): Promise<IDBPDatabase<SimpalOfflineDb>> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(
      new Error('IndexedDB tidak tersedia pada lingkungan ini.')
    );
  }

  if (!dbPromise) {
    dbPromise = openDB<SimpalOfflineDb>(OFFLINE_DB_NAME, OFFLINE_DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(OFFLINE_STORE_NAME)) {
          const store = db.createObjectStore(OFFLINE_STORE_NAME, {
            keyPath: 'clientDraftId',
          });
          store.createIndex('by-module', 'module');
          store.createIndex('by-target', 'targetEntityId');
          store.createIndex('by-updated', 'updatedAt');
        }
      },
    });
  }
  return dbPromise;
}

/**
 * Reset instance DB (berguna pada pengujian Vitest dengan fake-indexeddb).
 */
export async function resetOfflineDbConnection(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise.catch(() => null);
    db?.close();
    dbPromise = null;
  }
}

export interface CompressImageOptions {
  maxWidth?: number;
  quality?: number;
  outputMimeType?: 'image/jpeg' | 'image/webp';
}

/**
 * Mengompresi foto di sisi klien (maks. lebar 1600px, JPEG/WebP) sebelum disimpan ke IndexedDB
 * agar kuota penyimpanan ponsel tetap hemat. Pada lingkungan tanpa Canvas/DOM (mis. Vitest Node),
 * berkas gambar dikembalikan apa adanya sebagai Blob yang valid.
 */
export async function compressImageForOffline(
  fileOrBlob: File | Blob,
  options?: CompressImageOptions
): Promise<{ blob: Blob; mimeType: string; fileName: string }> {
  const maxWidth = options?.maxWidth ?? 1600;
  const quality = options?.quality ?? 0.82;
  const outputMimeType = options?.outputMimeType ?? 'image/jpeg';
  const rawName =
    'name' in fileOrBlob && typeof fileOrBlob.name === 'string' && fileOrBlob.name
      ? fileOrBlob.name
      : 'foto-bukti.jpg';

  const inputType = (fileOrBlob.type || 'image/jpeg').toLowerCase();
  if (!inputType.startsWith('image/') || typeof document === 'undefined') {
    return {
      blob: fileOrBlob,
      mimeType: inputType,
      fileName: rawName,
    };
  }

  try {
    const bitmap =
      typeof createImageBitmap === 'function'
        ? await createImageBitmap(fileOrBlob)
        : null;

    if (!bitmap) {
      return { blob: fileOrBlob, mimeType: inputType, fileName: rawName };
    }

    const ratio = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
    const targetWidth = Math.max(1, Math.round(bitmap.width * ratio));
    const targetHeight = Math.max(1, Math.round(bitmap.height * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return { blob: fileOrBlob, mimeType: inputType, fileName: rawName };
    }

    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    bitmap.close();

    const compressedBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), outputMimeType, quality);
    });

    if (!compressedBlob || compressedBlob.size >= fileOrBlob.size) {
      return { blob: fileOrBlob, mimeType: inputType, fileName: rawName };
    }

    const ext = outputMimeType === 'image/webp' ? '.webp' : '.jpg';
    const baseWithoutExt = rawName.replace(/\.[a-zA-Z0-9]+$/, '');

    return {
      blob: compressedBlob,
      mimeType: outputMimeType,
      fileName: `${baseWithoutExt}${ext}`,
    };
  } catch {
    return {
      blob: fileOrBlob,
      mimeType: inputType,
      fileName: rawName,
    };
  }
}

export interface SaveOfflineDraftInput {
  clientDraftId?: string;
  module: OfflineDraftModule;
  targetEntityId: string;
  entityCode: string;
  endpoint: string;
  method: 'POST' | 'PATCH';
  payload: Record<string, unknown>;
  files?: Array<{
    file: File | Blob;
    fileName?: string;
    entityType: 'SCHEDULE' | 'SURVEY';
    entityId: string;
  }>;
}

export async function saveOfflineDraft(
  input: SaveOfflineDraftInput
): Promise<OfflineFieldDraft> {
  const db = await getOfflineDb();
  const clientDraftId = input.clientDraftId ?? generateUuid();
  const existing = await db.get(OFFLINE_STORE_NAME, clientDraftId);
  const nowIso = new Date().toISOString();

  const compressedPhotos: OfflinePhotoBlobItem[] = existing?.photos
    ? [...existing.photos]
    : [];

  if (input.files && input.files.length > 0) {
    for (const item of input.files) {
      const compressed = await compressImageForOffline(item.file);
      const bytes = await compressed.blob.arrayBuffer();
      compressedPhotos.push({
        id: generateUuid(),
        fileName: item.fileName ?? compressed.fileName,
        mimeType: compressed.mimeType,
        bytes,
        sizeBytes: bytes.byteLength,
        entityType: item.entityType,
        entityId: item.entityId,
      });
    }
  }

  const draft: OfflineFieldDraft = {
    clientDraftId,
    module: input.module,
    targetEntityId: input.targetEntityId,
    entityCode: input.entityCode,
    endpoint: input.endpoint,
    method: input.method,
    payload: {
      ...input.payload,
      clientDraftId,
    },
    photos: compressedPhotos,
    syncStatus: 'TERSIMPAN_LOKAL',
    lastError: null,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };

  await db.put(OFFLINE_STORE_NAME, draft);
  return draft;
}

export async function listOfflineDrafts(
  filter?: { module?: OfflineDraftModule; targetEntityId?: string }
): Promise<OfflineFieldDraft[]> {
  const db = await getOfflineDb();
  let all: OfflineFieldDraft[];

  if (filter?.module) {
    all = await db.getAllFromIndex(OFFLINE_STORE_NAME, 'by-module', filter.module);
  } else if (filter?.targetEntityId) {
    all = await db.getAllFromIndex(
      OFFLINE_STORE_NAME,
      'by-target',
      filter.targetEntityId
    );
  } else {
    all = await db.getAll(OFFLINE_STORE_NAME);
  }

  if (filter?.module && filter?.targetEntityId) {
    all = all.filter((d) => d.targetEntityId === filter.targetEntityId);
  }

  return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function removeOfflineDraft(clientDraftId: string): Promise<void> {
  const db = await getOfflineDb();
  await db.delete(OFFLINE_STORE_NAME, clientDraftId);
}

export interface FlushOfflineResult {
  status: 'COMPLETED' | 'AUTH_REQUIRED' | 'PARTIAL_ERROR';
  syncedCount: number;
  failedCount: number;
  remainingCount: number;
}

/**
 * Mengirim antrean draf offline secara berurutan (cek sesi /api/auth/me -> unggah lampiran -> update entitas).
 * Bila sesi berakhir (HTTP 401), draf lokal TIDAK dihapus dan ditandai PERLU_MASUK_ULANG.
 */
export async function flushOfflineQueue(options?: {
  fetchImpl?: typeof fetch;
  module?: OfflineDraftModule;
  targetEntityId?: string;
}): Promise<FlushOfflineResult> {
  const fetchFn = options?.fetchImpl ?? fetch;
  const db = await getOfflineDb();
  const drafts = await listOfflineDrafts({
    module: options?.module,
    targetEntityId: options?.targetEntityId,
  });

  if (drafts.length === 0) {
    return {
      status: 'COMPLETED',
      syncedCount: 0,
      failedCount: 0,
      remainingCount: 0,
    };
  }

  // 1. Pemeriksaan sesi autentikasi terlebih dahulu
  try {
    const authRes = await fetchFn('/api/auth/me', { method: 'GET' });
    if (authRes.status === 401) {
      const nowIso = new Date().toISOString();
      for (const draft of drafts) {
        await db.put(OFFLINE_STORE_NAME, {
          ...draft,
          syncStatus: 'PERLU_MASUK_ULANG',
          lastError:
            'Sesi telah berakhir. Silakan masuk ulang; draf dan foto Anda tetap aman tersimpan di perangkat.',
          updatedAt: nowIso,
        });
      }
      return {
        status: 'AUTH_REQUIRED',
        syncedCount: 0,
        failedCount: 0,
        remainingCount: drafts.length,
      };
    }
  } catch {
    const nowIso = new Date().toISOString();
    for (const draft of drafts) {
      await db.put(OFFLINE_STORE_NAME, {
        ...draft,
        syncStatus: 'GAGAL_KIRIM',
        lastError: 'Perangkat masih offline atau server belum dapat dijangkau.',
        updatedAt: nowIso,
      });
    }
    return {
      status: 'PARTIAL_ERROR',
      syncedCount: 0,
      failedCount: drafts.length,
      remainingCount: drafts.length,
    };
  }

  let syncedCount = 0;
  let failedCount = 0;

  // Proses dari yang paling awal dibuat (FIFO)
  const ordered = [...drafts].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );

  for (const draft of ordered) {
    let workingDraft: OfflineFieldDraft = {
      ...draft,
      syncStatus: 'MENGIRIM_ULANG',
      lastError: null,
      updatedAt: new Date().toISOString(),
    };
    await db.put(OFFLINE_STORE_NAME, workingDraft);

    try {
      const updatedPhotos = [...workingDraft.photos];
      let hitAuthExpired = false;
      let resolvedServerEntityId =
        workingDraft.serverEntityId ?? workingDraft.targetEntityId;

      const uploadPendingPhotos = async (targetEntityIdForPhotos: string) => {
        for (let i = 0; i < updatedPhotos.length; i += 1) {
          const photo = updatedPhotos[i];
          if (photo.uploadedAttachmentId) {
            continue;
          }

          const effectiveEntityId = targetEntityIdForPhotos || photo.entityId;
          const formData = new FormData();
          const resolvedBlob =
            photo.bytes instanceof ArrayBuffer
              ? new Blob([photo.bytes], { type: photo.mimeType })
              : photo.blob instanceof Blob
                ? photo.blob
                : new Blob([], { type: photo.mimeType });
          const fileObj = new File([resolvedBlob], photo.fileName, {
            type: photo.mimeType,
          });
          formData.set('file', fileObj);
          formData.set('entityType', photo.entityType);
          formData.set('entityId', effectiveEntityId);

          const uploadRes = await fetchFn('/api/attachments', {
            method: 'POST',
            body: formData,
          });

          if (uploadRes.status === 401) {
            hitAuthExpired = true;
            break;
          }

          if (!uploadRes.ok) {
            const errPayload = (await uploadRes.json().catch(() => ({}))) as {
              message?: string;
            };
            throw new Error(
              errPayload.message ?? `Gagal mengunggah lampiran ${photo.fileName}.`
            );
          }

          const uploadJson = (await uploadRes.json()) as {
            data?: { id?: string };
          };
          updatedPhotos[i] = {
            ...photo,
            entityId: effectiveEntityId,
            uploadedAttachmentId: uploadJson.data?.id ?? 'UPLOADED',
          };

          // Simpan progres parsial lampiran ke IndexedDB agar retry berikutnya tidak menggandakan file
          workingDraft = {
            ...workingDraft,
            photos: updatedPhotos,
            updatedAt: new Date().toISOString(),
          };
          await db.put(OFFLINE_STORE_NAME, workingDraft);
        }
      };

      const sendMainEntityMutation = async (): Promise<boolean> => {
        const entityRes = await fetchFn(workingDraft.endpoint, {
          method: workingDraft.method,
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            ...workingDraft.payload,
            clientDraftId: workingDraft.clientDraftId,
          }),
        });

        if (entityRes.status === 401) {
          await db.put(OFFLINE_STORE_NAME, {
            ...workingDraft,
            photos: updatedPhotos,
            syncStatus: 'PERLU_MASUK_ULANG',
            lastError:
              'Sesi berakhir sebelum pembaruan tersimpan. Masuk ulang untuk melanjutkan.',
            updatedAt: new Date().toISOString(),
          });
          return false;
        }

        if (!entityRes.ok) {
          const errJson = (await entityRes.json().catch(() => ({}))) as {
            message?: string;
          };
          throw new Error(
            errJson.message ?? 'Gagal menyinkronkan pembaruan ke server.'
          );
        }

        const entityJson = (await entityRes.json().catch(() => ({}))) as {
          data?: { id?: string };
        };
        if (entityJson.data?.id) {
          resolvedServerEntityId = entityJson.data.id;
          workingDraft = {
            ...workingDraft,
            serverEntityId: resolvedServerEntityId,
            updatedAt: new Date().toISOString(),
          };
          await db.put(OFFLINE_STORE_NAME, workingDraft);
        }

        return true;
      };

      if (workingDraft.method === 'POST') {
        // Entitas baru (mis. POST /api/surveys): buat/sinkronkan entitas secara idempoten (clientDraftId) lebih dulu
        // untuk mendapatkan UUID server, lalu unggah seluruh foto ke entityId tersebut.
        const okEntity = await sendMainEntityMutation();
        if (!okEntity) {
          const rem = await db.count(OFFLINE_STORE_NAME);
          return {
            status: 'AUTH_REQUIRED',
            syncedCount,
            failedCount,
            remainingCount: rem,
          };
        }

        await uploadPendingPhotos(resolvedServerEntityId);
        if (hitAuthExpired) {
          await db.put(OFFLINE_STORE_NAME, {
            ...workingDraft,
            photos: updatedPhotos,
            syncStatus: 'PERLU_MASUK_ULANG',
            lastError:
              'Sesi berakhir saat mengunggah foto. Masuk ulang untuk melanjutkan pengiriman.',
            updatedAt: new Date().toISOString(),
          });
          const rem = await db.count(OFFLINE_STORE_NAME);
          return {
            status: 'AUTH_REQUIRED',
            syncedCount,
            failedCount,
            remainingCount: rem,
          };
        }
      } else {
        // Pembaruan entitas yang sudah ada (mis. PATCH jadwal L2T yang mensyaratkan foto bukti sudah masuk lebih dulu)
        await uploadPendingPhotos(resolvedServerEntityId);
        if (hitAuthExpired) {
          await db.put(OFFLINE_STORE_NAME, {
            ...workingDraft,
            photos: updatedPhotos,
            syncStatus: 'PERLU_MASUK_ULANG',
            lastError:
              'Sesi berakhir saat mengunggah foto. Masuk ulang untuk melanjutkan pengiriman.',
            updatedAt: new Date().toISOString(),
          });
          const rem = await db.count(OFFLINE_STORE_NAME);
          return {
            status: 'AUTH_REQUIRED',
            syncedCount,
            failedCount,
            remainingCount: rem,
          };
        }

        const okEntity = await sendMainEntityMutation();
        if (!okEntity) {
          const rem = await db.count(OFFLINE_STORE_NAME);
          return {
            status: 'AUTH_REQUIRED',
            syncedCount,
            failedCount,
            remainingCount: rem,
          };
        }
      }

      // Berhasil penuh -> hapus draf dari IndexedDB
      await db.delete(OFFLINE_STORE_NAME, workingDraft.clientDraftId);
      syncedCount += 1;
    } catch (err) {
      failedCount += 1;
      await db.put(OFFLINE_STORE_NAME, {
        ...workingDraft,
        syncStatus: 'GAGAL_KIRIM',
        lastError:
          err instanceof Error
            ? err.message
            : 'Gagal mengirim draf offline. Coba lagi.',
        updatedAt: new Date().toISOString(),
      });
    }
  }

  const remainingCount = await db.count(OFFLINE_STORE_NAME);
  return {
    status: failedCount > 0 ? 'PARTIAL_ERROR' : 'COMPLETED',
    syncedCount,
    failedCount,
    remainingCount,
  };
}
