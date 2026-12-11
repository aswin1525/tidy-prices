/*
 * Tidy Prices core: finds prices in text and reformats them.
 * It has no DOM access, so the content script, the popup and the Node tests share it.
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'tidyprices_settings';
  const RATES_KEY = 'tidyprices_rates'; // in storage.local: { base, rates: { INR: 84.1, ... }, updated, fetchedAt }

  const DEFAULTS = Object.freeze({
    enabled: true,
    convertTo: 'off', // off | INR | USD | EUR | GBP | JPY
    markConverted: true, // put "≈" in front of converted prices
    grouping: 'en-IN', // en-IN 2,13,500 | en-US 213,500 | de-DE 213.500 | fr-FR 213 500 | plain 213500
    decimals: 'auto', // auto (only when not .00) | keep | always | never
    compact: 'off', // off | indian (L / Cr) | western (K / M / B)
    roundCharm: false, // 999 -> 1,000 and 19.99 -> 20
    symbolStyle: 'keep', // keep | symbol | code
    symbolPosition: 'keep', // keep | before | after
    symbolSpace: false, // a space between a symbol and the number (codes always get one)
    showOriginal: true, // tooltip with the price as the site wrote it
    highlight: false, // dotted underline under prices that were changed
    disabledHosts: [],
  });

  const SYMBOLS = { INR: '₹', USD: '$', EUR: '€', GBP: '£', JPY: '¥' };
  const NO_DECIMALS = new Set(['JPY']);

  // Longer tokens first so "US$" wins over "$" and "Rs." over "Rs".
  const PREFIX_SYM = 'US\\$|\\$|₹|Rs\\.?|RS\\.?|INR|USD|EUR|GBP|JPY|€|£|¥';
  const SUFFIX_SYM = '₹|€|£|¥|\\$|INR|USD|EUR|GBP|JPY';
  // A grouped number (1,234 / 2,13,500 / 1.234 / 213 500 with no-break spaces) or a plain one,
  // with optional 1-2 decimals. The parser decides later which separator is the decimal one.
  const NUM =
    '\\d{1,3}(?:[,.\\u00a0\\u202f]\\d{2,3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?';
  const NUM_END = '(?!\\d|[.,]\\d)';
  // Skip prices that are already abbreviated ("₹2.1 L", "$3M"), including our own output.
  const NOT_COMPACT =
    '(?!\\s?(?:L|Cr|K|M|B|k|bn|mn|lakhs?|lacs?|crores?|thousand|million|billion)(?![\\p{L}\\d]))';

  const PRICE_SOURCE =
    `(?<![\\p{L}\\d])(${PREFIX_SYM})(\\s?)(${NUM})${NUM_END}${NOT_COMPACT}` +
    `|(?<![\\p{L}\\d.,])(${NUM})${NUM_END}(\\s?)(${SUFFIX_SYM})(?![\\p{L}])`;

  function priceRegex() {
    return new RegExp(PRICE_SOURCE, 'gu');
  }

  function currencyCode(token) {
    const t = token.trim();
    if (/^(₹|rs\.?|inr)$/i.test(t)) return 'INR';
    if (/^(us\$|\$|usd)$/i.test(t)) return 'USD';
    if (/^(€|eur)$/i.test(t)) return 'EUR';
    if (/^(£|gbp)$/i.test(t)) return 'GBP';
    if (/^(¥|jpy)$/i.test(t)) return 'JPY';
    return null;
  }

  /** Reads "2,13,500.00", "1.234,56", "12,50" or "213 500" into a number. */
  function parseAmount(raw) {
    let s = raw.replace(/[    ]/g, '');
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    let fracDigits = 0;

    if (lastComma !== -1 && lastDot !== -1) {
      const dec = lastComma > lastDot ? ',' : '.';
      const group = dec === ',' ? '.' : ',';
      s = s.split(group).join('');
      fracDigits = s.length - s.lastIndexOf(dec) - 1;
      s = s.replace(dec, '.');
    } else if (lastComma !== -1 || lastDot !== -1) {
      const sep = lastComma !== -1 ? ',' : '.';
      const count = s.split(sep).length - 1;
      const after = s.length - s.lastIndexOf(sep) - 1;
      if (count > 1 || after === 3) {
        s = s.split(sep).join(''); // grouping: 1,234 / 2,13,500 / 1.234.567
      } else {
        fracDigits = after; // decimal: 12,50 / 9.99
        s = s.replace(sep, '.');
      }
    }

    const value = Number(s);
    return Number.isFinite(value) ? { value, fracDigits } : null;
  }

  /** 999 -> 1000, 1299 -> 1300, 49 -> 50, 19.99 -> 20. Leaves 1249 alone. */
  function roundCharm(v) {
    const frac = v - Math.floor(v);
    if (frac >= 0.9) return Math.ceil(v);
    if (frac > 0) return v;
    const nines = String(Math.round(v)).match(/9+$/);
    if (!nines) return v;
    if (nines[0].length >= 2 || v < 100) {
      const step = 10 ** nines[0].length;
      return Math.ceil((v + 1) / step) * step;
    }
    return v;
  }

  function compactUnit(v, mode) {
    if (mode === 'indian') {
      if (v >= 1e7) return { div: 1e7, label: 'Cr' };
      if (v >= 1e5) return { div: 1e5, label: 'L' };
    } else if (mode === 'western') {
      if (v >= 1e9) return { div: 1e9, label: 'B' };
      if (v >= 1e6) return { div: 1e6, label: 'M' };
      if (v >= 1e4) return { div: 1e3, label: 'K' };
    }
    return null;
  }

  function numberFormat(locale, useGrouping, minF, maxF) {
    return new Intl.NumberFormat(locale, {
      useGrouping,
      minimumFractionDigits: minF,
      maximumFractionDigits: maxF,
    });
  }

  /**
   * Formats one price.
   * ctx: { token, position: 'before' | 'after', space: '' | ' ' }, the currency as the site wrote it.
   */
  function formatPrice(amount, ctx, s, rates) {
    const conv = convert(amount.value, currencyCode(ctx.token), s, rates);
    const code = conv ? conv.to : currencyCode(ctx.token);
    let v = conv ? conv.value : amount.value;
    if (s.roundCharm && !conv) v = roundCharm(v);

    const locale = s.grouping === 'plain' ? 'en-US' : s.grouping;
    const useGrouping = s.grouping !== 'plain';
    let num;
    const unit = compactUnit(v, s.compact);

    if (unit) {
      num = numberFormat(locale, useGrouping, 0, 2).format(v / unit.div) + ' ' + unit.label;
    } else {
      let digits;
      const hasFrac = Math.round(v * 100) % 100 !== 0;
      switch (s.decimals) {
        case 'never':
          digits = 0;
          break;
        case 'always':
          digits = 2;
          break;
        case 'keep':
          if (conv) digits = v >= 100 ? 0 : 2;
          else digits = v === amount.value ? Math.min(amount.fracDigits, 2) : 0;
          break;
        default:
          // A converted ₹1,02,345.67 is false precision: whole units from 100 up.
          digits = conv && v >= 100 ? 0 : hasFrac ? 2 : 0;
      }
      if (NO_DECIMALS.has(code) && s.decimals !== 'keep') digits = 0;
      num = numberFormat(locale, useGrouping, digits, digits).format(v);
    }

    let sym = ctx.token.trim();
    if (conv) sym = s.symbolStyle === 'code' ? code : SYMBOLS[code];
    else if (s.symbolStyle === 'symbol' && code) sym = SYMBOLS[code];
    else if (s.symbolStyle === 'code' && code) sym = code;

    const position =
      s.symbolPosition !== 'keep' ? s.symbolPosition : conv ? 'before' : ctx.position;
    let space;
    if (/[A-Za-z]/.test(sym)) space = ' ';
    else if (s.symbolStyle === 'keep' && s.symbolPosition === 'keep' && !s.symbolSpace)
      space = conv ? '' : ctx.space;
    else space = s.symbolSpace ? ' ' : '';

    // No-break space so the symbol never wraps away from the number.
    const gap = space ? ' ' : '';
    let text = position === 'after' ? num + gap + sym : sym + gap + num;
    if (conv && s.markConverted) text = '≈' + text;
    return { text, converted: conv };
  }

  /** Converts between the currencies we recognise using a USD-based rate table. */
  function convert(v, from, s, rates) {
    const to = s.convertTo;
    if (!to || to === 'off' || !from || from === to || !rates || !rates.rates) return null;
    const rf = rates.rates[from];
    const rt = rates.rates[to];
    if (!(rf > 0) || !(rt > 0)) return null;
    const rate = rt / rf;
    return { value: v * rate, from, to, rate };
  }

  function formatMatch(m, s, rates) {
    const prefix = m[1] !== undefined;
    const rawNum = prefix ? m[3] : m[4];
    const amount = parseAmount(rawNum);
    if (!amount) return null;
    const ctx = prefix
      ? { token: m[1], position: 'before', space: m[2] }
      : { token: m[6], position: 'after', space: m[5] };
    return formatPrice(amount, ctx, s, rates);
  }

  /**
   * Rewrites every price inside a run of text.
   * Returns { text, found, changed, items } where found counts prices seen and
   * items lists each changed one as { original, text, converted }.
   */
  function rewriteText(text, s, rates) {
    const re = priceRegex();
    let found = 0;
    const items = [];
    const out = text.replace(re, (...args) => {
      const match = args[0];
      found++;
      const r = formatMatch(args, s, rates);
      if (r === null || r.text === match) return match;
      items.push({ original: match.trim(), text: r.text, converted: r.converted });
      return r.text;
    });
    return { text: out, found, changed: out !== text, items };
  }

  function formatRate(rate) {
    return new Intl.NumberFormat('en-US', {
      maximumSignificantDigits: rate < 1 ? 3 : undefined,
      maximumFractionDigits: rate < 1 ? undefined : 2,
    }).format(rate);
  }

  /** The hover text: what the site showed, and the rate used when a price was converted. */
  function tooltipText(items, rates) {
    const lines = [];
    const originals = [...new Set(items.map((i) => i.original))];
    lines.push('Original: ' + originals.join(', '));
    const seen = new Set();
    for (const { converted: c } of items) {
      if (!c || seen.has(c.from + c.to)) continue;
      seen.add(c.from + c.to);
      lines.push(`1 ${c.from} = ${SYMBOLS[c.to]}${formatRate(c.rate)}`);
    }
    if (seen.size && rates && rates.updated) {
      const d = new Date(rates.updated);
      lines.push('Rate from ' + d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }));
    }
    return lines.join('\n');
  }

  /**
   * Treats a whole element's text as one price, for prices split across tags
   * like <span>₹</span><span>2,13,500</span><sup>.00</sup>. Returns null when the text is anything else.
   */
  function formatWhole(text, s, rates) {
    const t = text
      .replace(/[​-‍﻿]/g, '')
      .replace(/\s+/g, ' ')
      .replace(/(\d)\s*([.,])\s*(?=\d)/g, '$1$2')
      .trim();
    if (!t || t.length > 40) return null;
    const re = priceRegex();
    const m = re.exec(t);
    if (!m || m.index !== 0 || m[0].length !== t.length) return null;
    const r = formatMatch(m, s, rates);
    if (r === null) return null;
    return { text: r.text, original: t, changed: r.text !== t, converted: r.converted };
  }

  function normalize(stored) {
    const s = Object.assign({}, DEFAULTS, stored || {});
    if (!Array.isArray(s.disabledHosts)) s.disabledHosts = [];
    return s;
  }

  const api = {
    STORAGE_KEY,
    RATES_KEY,
    DEFAULTS,
    CURRENCIES: Object.keys(SYMBOLS),
    SYMBOLS,
    normalize,
    parseAmount,
    roundCharm,
    formatPrice,
    rewriteText,
    formatWhole,
    tooltipText,
    currencyCode,
  };

  root.TidyPrices = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
