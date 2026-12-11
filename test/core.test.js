// Run with: node --test test/
const test = require('node:test');
const assert = require('node:assert/strict');
const PF = require('../src/core.js');

const NB = ' ';
const fmt = (text, overrides = {}) => PF.rewriteText(text, PF.normalize(overrides)).text;

test('parses grouping and decimal separators', () => {
  assert.deepEqual(PF.parseAmount('2,13,500.00'), { value: 213500, fracDigits: 2 });
  assert.deepEqual(PF.parseAmount('1.234,56'), { value: 1234.56, fracDigits: 2 });
  assert.deepEqual(PF.parseAmount('1,234'), { value: 1234, fracDigits: 0 });
  assert.deepEqual(PF.parseAmount('12,50'), { value: 12.5, fracDigits: 2 });
  assert.deepEqual(PF.parseAmount('1.234.567'), { value: 1234567, fracDigits: 0 });
  assert.deepEqual(PF.parseAmount(`213${NB}500,00`), { value: 213500, fracDigits: 2 });
});

test('Indian grouping by default, drops .00', () => {
  assert.equal(fmt('Now ₹213500 only'), 'Now ₹2,13,500 only');
  assert.equal(fmt('Rs. 1,234,567.00'), `Rs.${NB}12,34,567`);
  assert.equal(fmt('$1,234,567.89'), '$12,34,567.89');
  assert.equal(fmt('12,50 €'), `12.50${NB}€`);
});

test('other groupings', () => {
  assert.equal(fmt('₹2,13,500', { grouping: 'en-US' }), '₹213,500');
  assert.equal(fmt('$1,234.5', { grouping: 'de-DE' }), '$1.234,50');
  assert.equal(fmt('₹2,13,500', { grouping: 'plain' }), '₹213500');
});

test('decimals options', () => {
  assert.equal(fmt('₹1,299', { decimals: 'always' }), '₹1,299.00');
  assert.equal(fmt('₹1,299.75', { decimals: 'never' }), '₹1,300');
  assert.equal(fmt('₹1,299.5', { decimals: 'keep' }), '₹1,299.5');
});

test('compact', () => {
  assert.equal(fmt('₹2,13,500', { compact: 'indian' }), '₹2.14 L');
  assert.equal(fmt('₹15,00,00,000', { compact: 'indian' }), '₹15 Cr');
  assert.equal(fmt('₹99,999', { compact: 'indian' }), '₹99,999');
  assert.equal(fmt('$1,234,567', { compact: 'western', grouping: 'en-US' }), '$1.23 M');
  assert.equal(fmt('$45,000', { compact: 'western' }), '$45 K');
});

test('charm rounding', () => {
  assert.equal(fmt('₹999', { roundCharm: true }), '₹1,000');
  assert.equal(fmt('₹1,29,999', { roundCharm: true }), '₹1,30,000');
  assert.equal(fmt('$19.99', { roundCharm: true }), '$20');
  assert.equal(fmt('₹1,249', { roundCharm: true }), '₹1,249');
});

test('symbol style and position', () => {
  assert.equal(fmt('Rs. 1,299', { symbolStyle: 'symbol' }), '₹1,299');
  assert.equal(fmt('₹1,299', { symbolStyle: 'code' }), `INR${NB}1,299`);
  assert.equal(fmt('₹1,299', { symbolPosition: 'after', symbolSpace: true }), `1,299${NB}₹`);
  assert.equal(fmt('12,50 €', { symbolPosition: 'before' }), '€12.50');
});

test('leaves non-prices and compact prices alone', () => {
  for (const t of ['Order 213500', 'Call 98765 43210', 'Hours 10', '₹2.1 L', '$3M raised', 'v1.2.3', 'ABC$100']) {
    assert.equal(fmt(t), t, t);
  }
});

test('output is stable when run again', () => {
  for (const o of [{}, { compact: 'indian' }, { symbolStyle: 'code' }, { grouping: 'de-DE', symbolPosition: 'after' }]) {
    const once = fmt('Was ₹2,13,500.00, now ₹1,99,999', o);
    assert.equal(fmt(once, o), once, JSON.stringify(o));
  }
});

test('formatWhole handles prices split across tags', () => {
  const s = PF.normalize({});
  assert.equal(PF.formatWhole('₹213500.00', s).text, '₹2,13,500');
  assert.equal(PF.formatWhole('₹ 2,13,500 . 00', s).text, `₹${NB}2,13,500`);
  assert.equal(PF.formatWhole('Only ₹213500', s), null);
});

const RATES = { base: 'USD', rates: { USD: 1, INR: 84, EUR: 0.9, GBP: 0.8, JPY: 150 }, updated: Date.UTC(2026, 11, 11) };
const conv = (text, overrides = {}) => PF.rewriteText(text, PF.normalize(overrides), RATES).text;

test('converts to the chosen currency', () => {
  assert.equal(conv('$1,000', { convertTo: 'INR' }), '≈₹84,000');
  assert.equal(conv('12,50 €', { convertTo: 'INR' }), '≈₹1,167');
  assert.equal(conv('$1.50', { convertTo: 'INR' }), '≈₹126');
  assert.equal(conv('₹84', { convertTo: 'USD', grouping: 'en-US' }), '≈$1');
  assert.equal(conv('₹2,13,500', { convertTo: 'USD', grouping: 'en-US' }), '≈$2,542');
  assert.equal(conv('$1,000', { convertTo: 'INR', markConverted: false, symbolStyle: 'code' }), `INR${NB}84,000`);
  assert.equal(conv('$1,000,000', { convertTo: 'INR', compact: 'indian' }), '≈₹8.4 Cr');
});

test('conversion leaves prices already in the target currency, and needs rates', () => {
  assert.equal(conv('₹2,13,500', { convertTo: 'INR' }), '₹2,13,500');
  assert.equal(fmt('$1,000', { convertTo: 'INR' }), '$1,000');
});

test('converted output is stable when run again', () => {
  const s = { convertTo: 'INR' };
  const once = conv('Was $1,299.99, now €999', s);
  assert.equal(conv(once, s), once);
});

test('tooltip lists the original and the rate', () => {
  const r = PF.rewriteText('$1,000', PF.normalize({ convertTo: 'INR' }), RATES);
  assert.equal(PF.tooltipText(r.items, RATES), 'Original: $1,000\n1 USD = ₹84\nRate from 11 Dec 2026');
});
