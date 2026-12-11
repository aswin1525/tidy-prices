(() => {
  'use strict';

  const PF = globalThis.TidyPrices;
  const ext = globalThis.browser?.storage ? globalThis.browser : globalThis.chrome;
  const KEY = PF.STORAGE_KEY;

  const SAMPLES = ['₹213500', 'Rs. 1,299.00', '₹1,29,999', '$1,234,567.89', '12,50 €'];
  const STALE_AFTER = 12 * 60 * 60 * 1000;

  const form = document.getElementById('form');
  const enabled = document.getElementById('enabled');
  const siteEnabled = document.getElementById('siteEnabled');
  const hostLabel = document.getElementById('host');
  const preview = document.getElementById('preview');
  const ratesLine = document.getElementById('rates');
  const ratesText = document.getElementById('ratesText');
  const refreshBtn = document.getElementById('refreshRates');

  let settings = PF.normalize();
  let rates = null;
  let ratesError = '';
  let loadingRates = false;
  let host = null;

  function ratesStatus() {
    if (loadingRates) return 'Getting today’s rates…';
    if (ratesError) return 'Couldn’t get rates: ' + ratesError;
    if (!rates) return 'No rates yet';
    const to = settings.convertTo;
    const day = new Date(rates.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const usd = to === 'USD' ? '1 EUR = $' + (1 / rates.rates.EUR).toFixed(2) : `1 USD = ${PF.SYMBOLS[to]}${rates.rates[to].toFixed(2)}`;
    return `${usd} · rates from ${day}`;
  }

  function render() {
    enabled.checked = settings.enabled;
    document.body.classList.toggle('off', !settings.enabled);
    siteEnabled.checked = !settings.disabledHosts.includes(host);
    siteEnabled.disabled = !host;
    for (const el of form.elements) {
      if (!el.name || !(el.name in settings)) continue;
      if (el.type === 'checkbox') el.checked = !!settings[el.name];
      else el.value = settings[el.name];
    }

    const converting = settings.convertTo !== 'off';
    ratesLine.hidden = !converting;
    ratesLine.classList.toggle('error', !!ratesError);
    ratesText.textContent = converting ? ratesStatus() : '';
    refreshBtn.disabled = loadingRates;

    preview.replaceChildren(
      ...SAMPLES.map((sample) => {
        const tr = document.createElement('tr');
        for (const text of [sample, '→', PF.rewriteText(sample, settings, rates).text]) {
          const td = document.createElement('td');
          td.textContent = text;
          tr.append(td);
        }
        return tr;
      })
    );
  }

  async function getRates(force) {
    loadingRates = true;
    ratesError = '';
    render();
    try {
      const res = await ext.runtime.sendMessage({ type: 'refreshRates', force });
      if (!res || !res.ok) throw new Error((res && res.error) || 'no answer');
      if (res.rates) rates = res.rates;
    } catch (e) {
      ratesError = String(e.message || e).replace(/^Error:\s*/, '');
    } finally {
      loadingRates = false;
      render();
    }
  }

  function save() {
    render();
    return ext.storage.sync.set({ [KEY]: settings });
  }

  form.addEventListener('change', (e) => {
    const el = e.target;
    settings[el.name] = el.type === 'checkbox' ? el.checked : el.value;
    save();
    if (el.name === 'convertTo' && el.value !== 'off' && (!rates || Date.now() - rates.fetchedAt > STALE_AFTER)) {
      getRates(false);
    }
  });

  refreshBtn.addEventListener('click', () => getRates(true));

  enabled.addEventListener('change', () => {
    settings.enabled = enabled.checked;
    save();
  });

  siteEnabled.addEventListener('change', () => {
    const others = settings.disabledHosts.filter((h) => h !== host);
    settings.disabledHosts = siteEnabled.checked ? others : [...others, host];
    save();
  });

  document.getElementById('reset').addEventListener('click', () => {
    // Keep the per-site choices; reset the format.
    settings = PF.normalize({ disabledHosts: settings.disabledHosts });
    save();
  });

  async function init() {
    try {
      const [tab] = await ext.tabs.query({ active: true, currentWindow: true });
      const url = tab?.url ? new URL(tab.url) : null;
      if (url && /^https?:$/.test(url.protocol)) host = url.hostname;
    } catch {
      host = null;
    }
    hostLabel.textContent = host || 'this page (not a website)';
    const [s, r] = await Promise.all([ext.storage.sync.get(KEY), ext.storage.local.get(PF.RATES_KEY)]);
    settings = PF.normalize(s && s[KEY]);
    rates = (r && r[PF.RATES_KEY]) || null;
    render();
    if (settings.convertTo !== 'off' && (!rates || Date.now() - rates.fetchedAt > STALE_AFTER)) getRates(false);
  }

  init();
})();
