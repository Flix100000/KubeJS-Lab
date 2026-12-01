// Tests run in Node, without a browser. Modules like api.ts read the address and the tab's storage
// as soon as they are imported, so these stand in for them. A test may still stub its own.

function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, String(value)),
  };
}

const g = globalThis as Record<string, unknown>;
g.location ??= { hash: '', pathname: '/' };
g.history ??= { replaceState: () => {} };
g.sessionStorage ??= memoryStorage();
g.localStorage ??= memoryStorage();
g.addEventListener ??= () => {};
