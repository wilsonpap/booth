// IndexedDB: settings (kv), frames, and every finished photo (shots, keyed by running number).
const DB_NAME = "booth";
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      db.createObjectStore("kv");
      db.createObjectStore("frames", { keyPath: "id" });
      db.createObjectStore("shots", { keyPath: "no" });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}

async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    const req = fn(s);
    if (req) req.onsuccess = () => (out = req.result);
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error("Storage transaction aborted"));
  });
}

export const kv = {
  get: (key) => tx("kv", "readonly", (s) => s.get(key)),
  set: (key, value) => tx("kv", "readwrite", (s) => s.put(value, key)),
};

export const frames = {
  all: () => tx("frames", "readonly", (s) => s.getAll()),
  get: (id) => tx("frames", "readonly", (s) => s.get(id)),
  put: (f) => tx("frames", "readwrite", (s) => s.put(f)),
  remove: (id) => tx("frames", "readwrite", (s) => s.delete(id)),
};

export const shots = {
  all: () => tx("shots", "readonly", (s) => s.getAll()),
  get: (no) => tx("shots", "readonly", (s) => s.get(no)),
  put: (shot) => tx("shots", "readwrite", (s) => s.put(shot)),
  remove: (no) => tx("shots", "readwrite", (s) => s.delete(no)),
  clear: () => tx("shots", "readwrite", (s) => s.clear()),
  count: () => tx("shots", "readonly", (s) => s.count()),
  /* newest first, at most n */
  latest: async (n) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const out = [];
      const t = db.transaction("shots", "readonly");
      const req = t.objectStore("shots").openCursor(null, "prev");
      req.onsuccess = () => {
        const c = req.result;
        if (c && out.length < n) { out.push(c.value); c.continue(); }
      };
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error);
    });
  },
};

/* hand out the next running number (persists across reloads; never reused) */
export async function nextNumber() {
  const n = ((await kv.get("counter")) || 0) + 1;
  await kv.set("counter", n);
  return n;
}
