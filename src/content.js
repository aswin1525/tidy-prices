/*
 * Tidy Prices content script: rewrites prices on the page and keeps up as the page changes.
 *
 * Two ways a price is changed:
 *  - inline: a text node like "Only ₹213500 today" gets a new nodeValue (the original is kept to undo it);
 *  - overlay: a price split across tags (<span>₹</span><span>2,13,500</span><sup>.00</sup>) is hidden
 *    and drawn again by a CSS ::after, so the site's own elements are never removed or reordered.
 */
(() => {
  'use strict';

  const PF = globalThis.TidyPrices;
  const ext = globalThis.browser?.storage ? globalThis.browser : globalThis.chrome;
  if (!PF || !ext?.storage || window.__tidyPricesLoaded) return;
  window.__tidyPricesLoaded = true;

  const HOST = 'pf-host';
  const HL = 'pf-hl';
  const TITLE_PREFIX = 'Original price: ';
  const SKIP_SELECTOR =
    'script,style,noscript,textarea,input,select,option,code,pre,kbd,samp,svg,math,template,iframe,canvas,[contenteditable=""],[contenteditable="true"]';
  const MAX_CLIMB = 4;
  const MAX_WHOLE_LENGTH = 60;

  let settings = PF.normalize();
  let running = false;

  /** text node -> { original, value }: what the site wrote and what we wrote. */
  const written = new Map();
  const hosts = new Set();
  const titled = new Set();

  function skipped(el) {
    return !el || el.closest(SKIP_SELECTOR) !== null;
  }

  function decorate(el, original) {
    if (settings.showOriginal && !el.hasAttribute('title')) {
      el.setAttribute('title', TITLE_PREFIX + original);
      titled.add(el);
    }
    if (settings.highlight && el.textContent.length <= MAX_WHOLE_LENGTH) el.classList.add(HL);
  }

  function makeHost(el, result) {
    el.classList.add(HOST);
    el.setAttribute('data-pf-text', result.text);
    hosts.add(el);
    decorate(el, result.original);
  }

  function unhost(el) {
    el.classList.remove(HOST, HL);
    el.removeAttribute('data-pf-text');
    hosts.delete(el);
    if (titled.has(el)) {
      if ((el.getAttribute('title') || '').startsWith(TITLE_PREFIX)) el.removeAttribute('title');
      titled.delete(el);
    }
  }

  function processText(node) {
    const value = node.nodeValue;
    if (!value || !/\d/.test(value)) return;
    const parent = node.parentElement;
    if (skipped(parent) || parent.closest('.' + HOST)) return;

    const rec = written.get(node);
    if (rec && rec.value === value) return; // already ours
    if (rec) written.delete(node); // the site changed it: this is the new original

    const res = PF.rewriteText(value, settings);
    if (res.changed) {
      node.nodeValue = res.text;
      written.set(node, { original: value, value: res.text });
      decorate(parent, res.originals.join(', '));
      return;
    }
    if (res.found) return; // a price, already in the wanted format

    // Not a whole price here: the price may be split across this element and its neighbours.
    let el = parent;
    for (let i = 0; i < MAX_CLIMB && el && el !== document.body; i++) {
      if (el.textContent.length > MAX_WHOLE_LENGTH) return;
      if (el.childElementCount > 0) {
        const whole = PF.formatWhole(el.textContent, settings);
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
      for (const el of titled) if (!el.isConnected) titled.delete(el);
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
    for (const [node, rec] of written) if (node.nodeValue === rec.value) node.nodeValue = rec.original;
    written.clear();
    [...hosts].forEach(unhost);
    for (const el of titled) {
      if ((el.getAttribute('title') || '').startsWith(TITLE_PREFIX)) el.removeAttribute('title');
    }
    titled.clear();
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
    running = true;
    walk(document.body);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  ext.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync' || !changes[PF.STORAGE_KEY]) return;
    settings = PF.normalize(changes[PF.STORAGE_KEY].newValue);
    apply();
  });

  Promise.resolve(ext.storage.sync.get(PF.STORAGE_KEY))
    .then((data) => {
      settings = PF.normalize(data && data[PF.STORAGE_KEY]);
    })
    .catch(() => {})
    .finally(apply);
})();
