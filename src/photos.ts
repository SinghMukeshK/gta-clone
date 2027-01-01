export type Photo = { id: number; blob: Blob }

/** The pictures taken with the phone. They stay in this browser and are sent nowhere. */
export class Photos {
    private db: Promise<IDBDatabase | null>; private loose: Photo[] = [] // loose: in a private window, until the page closes
    constructor() {
        this.db = new Promise((done) => { try { const r = indexedDB.open('city-photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' }); r.onsuccess = () => done(r.result); r.onerror = r.onblocked = () => done(null) } catch { done(null) } })
    }
    private async ask<T>(how: IDBTransactionMode, what: (s: IDBObjectStore) => IDBRequest<T>) { const db = await this.db; if (!db) return null; return new Promise<T | null>((done) => { try { const t = db.transaction('photos', how), r = what(t.objectStore('photos')); t.oncomplete = () => done(r.result); t.onerror = t.onabort = () => done(null) } catch { done(null) } }) }
    /** Newest first. */
    async list() { return [...await this.ask('readonly', (s) => s.getAll() as IDBRequest<Photo[]>) || [], ...this.loose].sort((a, b) => b.id - a.id) }
    async add(blob: Blob) { const p = { id: Date.now(), blob }; if (await this.ask('readwrite', (s) => s.put(p)) === null) this.loose.push(p); return p }
    async remove(id: number) { this.loose = this.loose.filter((p) => p.id !== id); await this.ask('readwrite', (s) => s.delete(id)) }
}
