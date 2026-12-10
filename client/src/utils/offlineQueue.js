const DB_NAME = 'mor_offline_sync_v1';
const STORE_NAME = 'pending_reports';
const FALLBACK_KEY = 'mor_pending_reports_fallback_v1';

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'localId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export async function enqueuePendingReport(report) {
  const item = {
    ...report,
    localId: report.localId || `pending-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    queuedAt: Date.now()
  };

  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    return item;
  } catch {
    try {
      const existing = JSON.parse(localStorage.getItem(FALLBACK_KEY) || '[]');
      existing.push(item);
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(existing));
    } catch {
      // ignore quota
    }
    return item;
  }
}

export async function listPendingReports() {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      return JSON.parse(localStorage.getItem(FALLBACK_KEY) || '[]');
    } catch {
      return [];
    }
  }
}

async function removePendingReport(localId) {
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(localId);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const existing = JSON.parse(localStorage.getItem(FALLBACK_KEY) || '[]');
      localStorage.setItem(
        FALLBACK_KEY,
        JSON.stringify(existing.filter((r) => r.localId !== localId))
      );
    } catch {
      // ignore
    }
  }
}

export async function flushPendingReports() {
  const pending = await listPendingReports();
  if (!pending.length) return { synced: 0, latestReports: null };

  let synced = 0;
  let latestReports = null;

  for (const item of pending) {
    try {
      const resp = await fetch('/api/community/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: item.type,
          routeId: item.routeId,
          fromStopId: item.fromStopId,
          toStopId: item.toStopId,
          reportedFareInr: item.reportedFareInr,
          hintText: item.hintText
        })
      });
      if (!resp.ok) continue;
      const data = await resp.json();
      if (Array.isArray(data?.reports)) latestReports = data.reports;
      await removePendingReport(item.localId);
      synced += 1;
    } catch {
      break;
    }
  }

  return { synced, latestReports };
}
