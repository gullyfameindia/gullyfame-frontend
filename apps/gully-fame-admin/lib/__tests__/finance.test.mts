/** Withdrawals: the panel always shows the money to send, which is less than the coin value when tax applies. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { payAmount, taxNote } = await import('../financeApi.ts');

test('with tax: pay the reduced amount and show how it was worked out', () => {
  const w = { amount: '₹255', pay: '₹229', tds: '₹26', tdsPaise: 2600, tdsPercent: 10 };
  assert.equal(payAmount(w), '₹229');
  assert.equal(taxNote(w), '₹255 − ₹26 TDS (10%)');
});

test('without tax, or with an older server: the full amount and no note', () => {
  assert.equal(payAmount({ amount: '₹200', pay: '₹200' }), '₹200');
  assert.equal(taxNote({ amount: '₹200', tds: '₹0', tdsPaise: 0, tdsPercent: 0 }), '');
  assert.equal(payAmount({ amount: '₹200' }), '₹200');
  assert.equal(taxNote({ amount: '₹200' }), '');
});
