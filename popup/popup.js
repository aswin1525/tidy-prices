(() => {
  'use strict';

  const PF = globalThis.TidyPrices;
  const ext = globalThis.browser?.storage ? globalThis.browser : globalThis.chrome;
  const KEY = PF.STORAGE_KEY;

  const SAMPLES = ['₹213500', 'Rs. 1,299.00', '₹1,29,999', '$1,234,567.89', '12,50 €'];

  const form = document.getElementById('form');
  const enabled = document.getElementById('enabled');
  const siteEnabled = document.getElementById('siteEnabled');
  const hostLabel = document.getElementById('host');
  const preview = document.getElementById('preview');

  let settings = PF.normalize();
  let host = null;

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
    preview.replaceChildren(
      ...SAMPLES.map((sample) => {
        const tr = document.createElement('tr');
        for (const text of [sample, '→', PF.rewriteText(sample, settings).text]) {
          const td = document.createElement('td');
          td.textContent = text;
          tr.append(td);
        }
        return tr;
      })
    );
  }

  function save() {
    render();
    return ext.storage.sync.set({ [KEY]: settings });
  }

  form.addEventListener('change', (e) => {
    const el = e.target;
    settings[el.name] = el.type === 'checkbox' ? el.checked : el.value;
    save();
  });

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
    const data = await ext.storage.sync.get(KEY);
    settings = PF.normalize(data && data[KEY]);
    render();
  }

  init();
})();
