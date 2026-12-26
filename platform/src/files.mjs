// Where file parts are kept. Previews get their own store, so a test never touches real files.
import { getStore } from '@netlify/blobs';

export function blobFiles(context) {
  const store = getStore({ name: context === 'production' ? 'client-files' : 'client-files-preview', consistency: 'strong' });
  return {
    put: (key, bytes) => store.set(key, bytes),
    get: async key => { const b = await store.get(key, { type: 'arrayBuffer' }); return b && new Uint8Array(b); },
    remove: key => store.delete(key),
  };
}
export function memoryFiles() {
  const m = new Map();
  return { put: async (k, b) => { m.set(k, new Uint8Array(b)); }, get: async k => m.get(k) ?? null, remove: async k => { m.delete(k); }, size: () => m.size };
}
