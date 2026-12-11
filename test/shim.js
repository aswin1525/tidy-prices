// Test-only stand-in for chrome.storage / chrome.tabs, so the content script and popup
// run in a plain page. localStorage plus the "storage" event connect the demo and its popup frame.
(() => {
  const PREFIX = 'tidyprices-shim:';
  const listeners = [];
  const parse = (v) => (v == null ? undefined : JSON.parse(v));
  const fire = (changes) => listeners.forEach((fn) => fn(changes, 'sync'));

  const sync = {
    async get(key) {
      const v = localStorage.getItem(PREFIX + key);
      return v == null ? {} : { [key]: JSON.parse(v) };
    },
    async set(obj) {
      for (const [k, v] of Object.entries(obj)) {
        const old = parse(localStorage.getItem(PREFIX + k));
        localStorage.setItem(PREFIX + k, JSON.stringify(v));
        fire({ [k]: { oldValue: old, newValue: v } });
      }
    },
  };

  window.addEventListener('storage', (e) => {
    if (!e.key || !e.key.startsWith(PREFIX)) return;
    fire({ [e.key.slice(PREFIX.length)]: { oldValue: parse(e.oldValue), newValue: parse(e.newValue) } });
  });

  window.chrome = {
    storage: { sync, onChanged: { addListener: (fn) => listeners.push(fn) } },
    tabs: { query: async () => [{ url: window.top.location.href }] },
  };
})();
