/* ============================================================
   storage.js — IndexedDB persistence for conversation data
   ============================================================ */

const Store = (() => {
  const DB_NAME = 'claude-backup-viewer';
  const DB_VERSION = 1;
  const STORE_NAME = 'conversations';

  let db = null;

  function open() {
    return new Promise((resolve, reject) => {
      if (db) return resolve(db);

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (e) => {
        const database = e.target.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          const store = database.createObjectStore(STORE_NAME, { keyPath: 'uuid' });
          store.createIndex('created_at', 'created_at', { unique: false });
          store.createIndex('unread', 'unread', { unique: false });
        }
      };

      request.onsuccess = (e) => {
        db = e.target.result;
        resolve(db);
      };

      request.onerror = () => reject(new Error('IndexedDB 打开失败'));
    });
  }

  function getStore(mode = 'readonly') {
    const tx = db.transaction(STORE_NAME, mode);
    return tx.objectStore(STORE_NAME);
  }

  // ── Bulk insert conversations ─────────────────────────
  function saveAll(conversations) {
    return new Promise((resolve, reject) => {
      open().then(() => {
        const store = getStore('readwrite');
        let count = 0;
        let errors = 0;

        store.clear().onsuccess = () => {
          conversations.forEach(conv => {
            const req = store.add(conv);
            req.onsuccess = () => { count++; };
            req.onerror = () => { errors++; };
          });

          db.addEventListener('transactioncomplete', function handler() {
            db.removeEventListener('transactioncomplete', handler);
            resolve({ count, errors });
          });
        };
      }).catch(reject);
    });
  }

  // ── Get all conversations, sorted by created_at desc ──
  function getAll() {
    return new Promise((resolve, reject) => {
      open().then(() => {
        const store = getStore();
        const index = store.index('created_at');
        const results = [];

        index.openCursor(null, 'prev').onsuccess = (e) => {
          const cursor = e.target.result;
          if (cursor) {
            results.push(cursor.value);
            cursor.continue();
          } else {
            resolve(results);
          }
        };

        index.openCursor(null, 'prev').onerror = () => reject(new Error('读取数据失败'));
      }).catch(reject);
    });
  }

  // ── Get single conversation ───────────────────────────
  function get(uuid) {
    return new Promise((resolve, reject) => {
      open().then(() => {
        const req = getStore().get(uuid);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(new Error('读取失败'));
      }).catch(reject);
    });
  }

  // ── Mark as read ──────────────────────────────────────
  function markRead(uuid) {
    return new Promise((resolve, reject) => {
      open().then(() => {
        const store = getStore('readwrite');
        const req = store.get(uuid);
        req.onsuccess = () => {
          const data = req.result;
          if (data) {
            data.unread = false;
            store.put(data).onsuccess = () => resolve();
          } else {
            resolve();
          }
        };
        req.onerror = () => reject(new Error('更新失败'));
      }).catch(reject);
    });
  }

  // ── Get count ─────────────────────────────────────────
  function count() {
    return new Promise((resolve, reject) => {
      open().then(() => {
        const req = getStore().count();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(new Error('计数失败'));
      }).catch(reject);
    });
  }

  // ── Clear all data ────────────────────────────────────
  function clear() {
    return new Promise((resolve, reject) => {
      open().then(() => {
        const req = getStore('readwrite').clear();
        req.onsuccess = () => resolve();
        req.onerror = () => reject(new Error('清除失败'));
      }).catch(reject);
    });
  }

  return { open, saveAll, getAll, get, markRead, count, clear };
})();
