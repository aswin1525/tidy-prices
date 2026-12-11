/*
 * Tidy Prices background worker: keeps exchange rates fresh in storage.local.
 * Rates come from ExchangeRate-API's free endpoint (no key, updated daily).
 */
const ext = globalThis.browser?.storage ? globalThis.browser : globalThis.chrome;

const RATES_KEY = 'tidyprices_rates';
const RATES_URL = 'https://open.er-api.com/v6/latest/USD';
const MAX_AGE = 12 * 60 * 60 * 1000;

async function refreshRates() {
  const res = await fetch(RATES_URL, { cache: 'no-store' });
  if (!res.ok) throw new Error('Rates request failed: ' + res.status);
  const data = await res.json();
  if (data.result !== 'success' || !data.rates) throw new Error('Rates response was not usable');
  const rates = {
    base: 'USD',
    rates: data.rates,
    updated: data.time_last_update_unix * 1000,
    fetchedAt: Date.now(),
    source: 'open.er-api.com',
  };
  await ext.storage.local.set({ [RATES_KEY]: rates });
  return rates;
}

async function ensureFresh() {
  const data = await ext.storage.local.get(RATES_KEY);
  const rates = data[RATES_KEY];
  if (!rates || Date.now() - rates.fetchedAt > MAX_AGE) {
    try {
      await refreshRates();
    } catch (e) {
      console.warn('Tidy Prices:', e);
    }
  }
}

ext.runtime.onInstalled.addListener(() => {
  ext.alarms.create('rates', { periodInMinutes: 360 });
  ensureFresh();
});
ext.runtime.onStartup.addListener(ensureFresh);
ext.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'rates') ensureFresh();
});

ext.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== 'refreshRates') return false;
  const work = msg.force ? refreshRates() : ensureFresh().then(() => ext.storage.local.get(RATES_KEY)).then((d) => d[RATES_KEY]);
  work.then(
    (rates) => sendResponse({ ok: true, rates }),
    (e) => sendResponse({ ok: false, error: String(e?.message || e) })
  );
  return true; // answer comes later
});
