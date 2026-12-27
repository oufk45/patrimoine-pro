/** Petit stockage clé → valeur sur IndexedDB, pour la session, le cache Supabase et le budget */
const DB_NAME = 'patrimoinepro-cloud'
const STORE = 'kv'

let opening: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  return (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      db.onclose = () => (opening = null)
      db.onversionchange = () => {
        db.close()
        opening = null
      }
      resolve(db)
    }
  }).catch((error) => {
    opening = null
    throw error
  }))
}

/** Lecture puis écriture dans une seule transaction ; `undefined` efface la clé */
async function update<T>(key: string, change: (current: T | undefined) => T | undefined): Promise<T | undefined> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    const read = store.get(key) as IDBRequest<T | undefined>
    let next: T | undefined
    let failure: unknown
    read.onsuccess = () => {
      try {
        next = change(read.result)
        if (next === undefined) store.delete(key)
        else store.put(next, key)
      } catch (error) {
        failure = error
        tx.abort()
      }
    }
    tx.oncomplete = () => resolve(next)
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('Écriture annulée'))
  })
}

export const kv = {
  update,
  get: async <T>(key: string): Promise<T | undefined> => {
    const db = await open()
    return new Promise((resolve, reject) => {
      const read = db.transaction(STORE).objectStore(STORE).get(key)
      read.onsuccess = () => resolve(read.result)
      read.onerror = () => reject(read.error)
    })
  },
  remove: async (key: string) => void (await update(key, () => undefined)),
}
