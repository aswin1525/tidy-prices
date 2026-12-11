/*
 * Tidy Prices content script: rewrites prices on the page and keeps up as the page changes.
 *
 * Two ways a price is changed:
 *  - inline: a text node like "Only ₹213500 today" gets a new nodeValue (the original is kept to undo it);
 *  - overlay: a price split across tags (<span>₹</span><span>2,13,500</span><sup>.00</sup>) is hidden
 *    and drawn again by a CSS ::after, so the site's own elements are never removed or reordered.
 * Hovering a changed price shows the original (and the rate, when converted) in a small tooltip.
 */
(() => {
  'use strict';

  const PF = globalThis.TidyPrices;
  const ext = globalThis.browser?.storage ? globalThis.browser : globalThis.chrome;
  if (!PF || !ext?.storage || window.__tidyPricesLoaded) return;
  window.__tidyPricesLoaded = true;

  const HOST = 'pf-host';
  const HL = 'pf-hl';
  const SKIP_SELECTOR =
    'script,style,noscript,textarea,input,select,option,code,pre,kbd,samp,svg,math,template,iframe,canvas,[contenteditable=""],[contenteditable="true"],[data-tidyprices-ignore]';
  const MAX_CLIMB = 4;
  const MAX_WHOLE_LENGTH = 60;
  const MAX_TIP_CLIMB = 6;

  let settings = PF.normalize();
  let rates = null;
  let running = false;
  let askedForRates = false;

  /** text node -> { original, value }: what the site wrote and what we wrote. */
  const written = new Map();
  const hosts = new Set();
  /** element -> changed price items inside it, for the hover tooltip. */
  const tips = new Map();

  function skipped(el) {
    return !el || el.closest(SKIP_SELECTOR) !== null;
  }

  function decorate(el, items) {
    const prev = tips.get(el) || [];
    tips.set(el, prev.concat(items).slice(-6));
    if (settings.highlight && el.textContent.length <= MAX_WHOLE_LENGTH) el.classList.add(HL);
  }

  function makeHost(el, result) {
    el.classList.add(HOST);
    el.setAttribute('data-pf-text', result.text);
    hosts.add(el);
    decorate(el, [result]);
  }

  function unhost(el) {
    el.classList.remove(HOST, HL);
    el.removeAttribute('data-pf-text');
    hosts.delete(el);
    tips.delete(el);
  }

  function processText(node) {
    const value = node.nodeValue;
    if (!value || !/\d/.test(value)) return;
    const parent = node.parentElement;
    if (skipped(parent) || parent.closest('.' + HOST)) return;

    const rec = written.get(node);
    if (rec && rec.value === value) return; // already ours
    if (rec) written.delete(node); // the site changed it: this is the new original

    const res = PF.rewriteText(value, settings, rates);
    if (res.changed) {
      node.nodeValue = res.text;
      written.set(node, { original: value, value: res.text });
      decorate(parent, res.items);
      return;
    }
    if (res.found) return; // a price, already in the wanted format

    // Not a whole price here: the price may be split across this element and its neighbours.
    let el = parent;
    for (let i = 0; i < MAX_CLIMB && el && el !== document.body; i++) {
      if (el.textContent.length > MAX_WHOLE_LENGTH) return;
      if (el.childElementCount > 0) {
        const whole = PF.formatWhole(el.textContent, settings, rates);
        if (whole) {
          if (whole.changed && !hosts.has(el)) makeHost(el, whole);
          return;
        }
      }
      el = el.parentElement;
    }
  }

  function walk(root) {
    if (root.nodeType === Node.TEXT_NODE) return processText(root);
    if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
    if (root.nodeType === Node.ELEMENT_NODE && skipped(root)) return;
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (/\d/.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    const nodes = [];
    for (let n = tw.nextNode(); n; n = tw.nextNode()) nodes.push(n);
    nodes.forEach(processText);
  }

  // ---- Hover tooltip ----
  // Drawn by us rather than a title attribute: it appears at once, works where native
  // tooltips don't, and sits in a closed shadow root so the site's CSS can't touch it.

  let tip = null;
  let tipFor = null;

  function tipBox() {
    if (tip) return tip;
    const host = document.createElement('tidy-prices-tip');
    host.style.cssText =
      'all:initial;position:fixed;z-index:2147483647;pointer-events:none;top:0;left:0;display:none';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML =
      '<style>div{font:12px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;color:#fff;' +
      'background:rgba(24,24,27,.95);padding:6px 9px;border-radius:7px;white-space:pre;' +
      'box-shadow:0 6px 18px rgba(0,0,0,.22);font-variant-numeric:tabular-nums}' +
      'div::first-line{font-weight:600}</style><div></div>';
    tip = { host, box: root.querySelector('div') };
    document.documentElement.append(tip.host);
    return tip;
  }

  function placeTip(x, y) {
    const t = tipBox();
    const w = t.host.offsetWidth;
    const h = t.host.offsetHeight;
    let left = x + 12;
    let top = y + 16;
    if (left + w > innerWidth - 6) left = Math.max(6, x - w - 12);
    if (top + h > innerHeight - 6) top = Math.max(6, y - h - 12);
    t.host.style.left = left + 'px';
    t.host.style.top = top + 'px';
  }

  function hideTip() {
    tipFor = null;
    if (tip) tip.host.style.display = 'none';
  }

  function tippedAncestor(target) {
    let el = target instanceof Element ? target : target?.parentElement;
    for (let i = 0; el && i < MAX_TIP_CLIMB; i++, el = el.parentElement) {
      if (tips.has(el)) return el;
    }
    return null;
  }

  document.addEventListener(
    'mousemove',
    (e) => {
      if (!running || !settings.showOriginal || !tips.size) return hideTip();
      const el = tippedAncestor(e.target);
      if (!el) return tipFor && hideTip();
      const t = tipBox();
      if (el !== tipFor) {
        tipFor = el;
        t.box.textContent = PF.tooltipText(tips.get(el), rates);
        t.host.style.display = 'block';
      }
      placeTip(e.clientX, e.clientY);
    },
    { passive: true, capture: true }
  );
  addEventListener('scroll', hideTip, { passive: true, capture: true });
  addEventListener('blur', hideTip);

  // ---- Keeping up with pages that change after load ----

  // Changes are handled inside the observer callback, which runs before the next paint,
  // so an updated price never shows in the site's format for a frame.
  const pending = new Set();
  let flushes = 0;

  function queue(node) {
    pending.add(node);
  }

  function flush() {
    const nodes = [...pending];
    pending.clear();
    for (const n of nodes) if (n.isConnected) walk(n);
    if (++flushes % 50 === 0) {
      for (const n of written.keys()) if (!n.isConnected) written.delete(n);
      for (const el of hosts) if (!el.isConnected) hosts.delete(el);
      for (const el of tips.keys()) if (!el.isConnected) tips.delete(el);
    }
  }

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'characterData') {
        const rec = written.get(m.target);
        if (rec && rec.value === m.target.nodeValue) continue; // our own write
        queue(m.target);
      } else {
        m.addedNodes.forEach(queue);
      }
      // The site redrew part of a split price: drop the overlay and read it again.
      const el = m.target.nodeType === Node.ELEMENT_NODE ? m.target : m.target.parentElement;
      const host = el?.closest('.' + HOST);
      if (host) {
        unhost(host);
        queue(host);
      }
    }
    flush();
  });

  function revertAll() {
    observer.disconnect();
    observer.takeRecords();
    pending.clear();
    hideTip();
    for (const [node, rec] of written) if (node.nodeValue === rec.value) node.nodeValue = rec.original;
    written.clear();
    [...hosts].forEach(unhost);
    tips.clear();
    document.querySelectorAll('.' + HL).forEach((el) => el.classList.remove(HL));
    observer.takeRecords();
    running = false;
  }

  function shouldRun() {
    return settings.enabled && !settings.disabledHosts.includes(location.hostname);
  }

  function apply() {
    if (running) revertAll();
    if (!shouldRun() || !document.body) return;
    if (settings.convertTo !== 'off' && !rates && !askedForRates) {
      askedForRates = true; // the answer arrives through storage.onChanged
      Promise.resolve(ext.runtime?.sendMessage?.({ type: 'refreshRates' })).catch(() => {});
    }
    running = true;
    walk(document.body);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  ext.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes[PF.STORAGE_KEY]) {
      settings = PF.normalize(changes[PF.STORAGE_KEY].newValue);
      apply();
    } else if (area === 'local' && changes[PF.RATES_KEY]) {
      rates = changes[PF.RATES_KEY].newValue || null;
      if (settings.convertTo !== 'off') apply();
    }
  });

  Promise.all([
    Promise.resolve(ext.storage.sync.get(PF.STORAGE_KEY)).catch(() => null),
    Promise.resolve(ext.storage.local.get(PF.RATES_KEY)).catch(() => null),
  ])
    .then(([s, r]) => {
      settings = PF.normalize(s && s[PF.STORAGE_KEY]);
      rates = (r && r[PF.RATES_KEY]) || null;
    })
    .finally(apply);
})();
