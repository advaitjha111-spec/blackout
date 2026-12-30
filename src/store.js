import { identity, verify } from "./relay.js";
const ready = new Promise((ok, fail) => {
  const req = indexedDB.open("blackout-v1", 1);
  req.onupgradeneeded = () => {
    for (const s of ["profile", "facts"]) req.result.createObjectStore(s);
  };
  req.onsuccess = () => ok(req.result);
  req.onerror = () => fail(req.error);
});
async function transaction(table, mode, run) {
  const db = await ready;
  return new Promise((ok, fail) => {
    const tx = db.transaction(table, mode);
    tx.onabort = () => fail(tx.error || Error("Could not save offline"));
    const result = run(tx.objectStore(table));
    tx.oncomplete = () => ok(result?.result);
  });
}
export async function myKey() {
  const spare = await identity();
  return transaction("profile", "readwrite", (s) => {
    const r = s.get("device");
    r.onsuccess = () => {
      if (!r.result) s.put(spare, "device");
    };
    return r;
  }).then((key) => key || spare);
}
export async function all() {
  const records = await transaction("facts", "readonly", (s) => s.getAll());
  return Promise.all(records.map(verify));
}
export async function save(list) {
  return transaction("facts", "readwrite", (s) => {
    for (const f of list) s.put(f.wire, f.id);
  });
}
export async function clear() {
  return transaction("facts", "readwrite", (s) => s.clear());
}
