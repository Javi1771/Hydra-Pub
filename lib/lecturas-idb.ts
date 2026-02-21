/**
 * lib/lecturas-idb.ts
 *
 * Helpers para almacenamiento offline de lecturas en IndexedDB.
 * SOLO importar desde componentes "use client" — usa APIs de browser.
 */

import type { LecturaLocal } from '@/types/lecturas';

const DB_NAME    = 'hydra-lecturas';
const DB_VERSION = 1;
const STORE      = 'lecturas';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('estado',    'estado',    { unique: false });
        store.createIndex('medidor_id','medidor_id',{ unique: false });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

/** Guarda (o sobreescribe) una lectura local. */
export async function saveLecturaLocal(lectura: LecturaLocal): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE, 'readwrite');
  await wrap(tx.objectStore(STORE).put(lectura));
}

/** Devuelve todas las lecturas locales. */
export async function getAllLecturasLocales(): Promise<LecturaLocal[]> {
  const db = await openDB();
  const tx = db.transaction(STORE, 'readonly');
  return wrap<LecturaLocal[]>(tx.objectStore(STORE).getAll());
}

/** Devuelve lecturas filtradas por estado. */
export async function getLecturasByEstado(
  estado: 'pendiente' | 'error'
): Promise<LecturaLocal[]> {
  const db = await openDB();
  const tx = db.transaction(STORE, 'readonly');
  return wrap<LecturaLocal[]>(
    tx.objectStore(STORE).index('estado').getAll(estado)
  );
}

/** Actualiza el estado de una lectura local (p.ej. tras intento de sync fallido). */
export async function updateLecturaLocalEstado(
  id: string,
  estado: 'pendiente' | 'error',
  error_mensaje?: string
): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const lectura = await wrap<LecturaLocal>(store.get(id));
  if (lectura) {
    await wrap(
      store.put({ ...lectura, estado, error_mensaje: error_mensaje ?? null })
    );
  }
}

/** Elimina una lectura local (tras sincronización exitosa). */
export async function deleteLecturaLocal(id: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE, 'readwrite');
  await wrap(tx.objectStore(STORE).delete(id));
}

// ─── Utilidades de foto ───────────────────────────────────────────────────────

/** Convierte un File a base64 data URL para guardar offline. */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload  = () => resolve(reader.result as string);
    reader.onerror = reject;
  });
}

/** Convierte un data URL base64 a Blob para subirlo a Supabase Storage. */
export function base64ToBlob(dataUrl: string): Blob {
  const [header, data] = dataUrl.split(',');
  const mime           = header.match(/:(.*?);/)?.[1] ?? 'image/jpeg';
  const byteString     = atob(data);
  const arr            = new Uint8Array(byteString.length);
  for (let i = 0; i < byteString.length; i++) {
    arr[i] = byteString.charCodeAt(i);
  }
  return new Blob([arr], { type: mime });
}
