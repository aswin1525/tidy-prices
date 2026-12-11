// Test-only stand-in for the extension APIs (storage.sync, storage.local, runtime, tabs), so the
// content script and popup run in a plain page. localStorage plus the "storage" event connect the
// demo and its popup frame. refreshRates fetches live rates, falling back to a fixed sample table.
(() => {
  const PREFIX = 'tidyprices-shim:';
  const RATES_KEY = 'tidyprices_rates';
  const listeners = [];
  const parse = (v) => (v == null ? undefined : JSON.parse(v));
  const fire = (changes, area) => listeners.forEach((fn) => fn(changes, area));

  const SAMPLE_RATES = {
    base: 'USD',
    rates: { USD: 1, INR: 84.5, EUR: 0.95, GBP: 0.79, JPY: 152 },
    updated: Date.UTC(2026, 11, 11),
    fetchedAt: Date.now(),
    source: 'sample (offline)',
  };

  function area(name) {
    const p = PREFIX + name + ':';
    return {
      async get(key) {
        const v = localStorage.getItem(p + key);
        return v == null ? {} : { [key]: JSON.parse(v) };
      },
      async set(obj) {
        for (const [k, v] of Object.entries(obj)) {
          const old = parse(localStorage.getItem(p + k));
          localStorage.setItem(p + k, JSON.stringify(v));
          fire({ [k]: { oldValue: old, newValue: v } }, name);
        }
      },
    };
  }
  const sync = area('sync');
  const local = area('local');

  window.addEventListener('storage', (e) => {
    const m = e.key && e.key.match(/^tidyprices-shim:(sync|local):(.+)$/);
    if (!m) return;
    fire({ [m[2]]: { oldValue: parse(e.oldValue), newValue: parse(e.newValue) } }, m[1]);
  });

  async function refreshRates() {
    let rates;
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/USD', { cache: 'no-store' });
      const data = await res.json();
      if (data.result !== 'success') throw new Error('bad response');
      rates = { base: 'USD', rates: data.rates, updated: data.time_last_update_unix * 1000, fetchedAt: Date.now(), source: 'open.er-api.com' };
    } catch {
      rates = { ...SAMPLE_RATES, fetchedAt: Date.now() };
    }
    await local.set({ [RATES_KEY]: rates });
    return rates;
  }

  window.chrome = {
    storage: { sync, local, onChanged: { addListener: (fn) => listeners.push(fn) } },
    runtime: {
      async sendMessage(msg) {
        if (msg && msg.type === 'refreshRates') return { ok: true, rates: await refreshRates() };
        return undefined;
      },
    },
    tabs: { query: async () => [{ url: window.top.__shimTabUrl || window.top.location.href }] },
  };
})();
