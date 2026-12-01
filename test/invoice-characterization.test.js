const test = require('node:test');
const assert = require('node:assert/strict');

const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');
const reports = require('../lib/reports');

test('invoice matches the billed total and HSN GST when no coupon is used', () => {
  const items = [{
    id: 1,
    name: 'Rice',
    sku: 'RICE-1',
    hsn: '1006',
    price: 100,
    qty: 1
  }];
  const ledgerTotals = pricing.computeTotals(items, '');
  const invoiceFigures = invoice.computeInvoiceFigures({
    items,
    coupon: '',
    tax: ledgerTotals.tax,
    total: ledgerTotals.total
  });

  assert.equal(ledgerTotals.tax, 5);
  assert.equal(ledgerTotals.total, 105);
  assert.equal(invoiceFigures.rows[0].gstPercent, 5);
  assert.equal(invoiceFigures.tax, ledgerTotals.tax);
  assert.equal(invoiceFigures.total, ledgerTotals.total);
});

test('invoice matches HSN GST and percentage coupon pricing recorded on the order', () => {
  const items = [{
    id: 2,
    name: 'Rice',
    hsn: '1006',
    price: 1000,
    qty: 1
  }];
  const ledgerTotals = pricing.computeTotals(items, 'SAVE10');
  const invoiceFigures = invoice.computeInvoiceFigures({
    items,
    coupon: 'SAVE10',
    tax: ledgerTotals.tax,
    total: ledgerTotals.total
  });

  assert.deepEqual(
    { discount: ledgerTotals.discount, tax: ledgerTotals.tax, total: ledgerTotals.total },
    { discount: 100, tax: 45, total: 945 }
  );
  assert.deepEqual(
    { discount: invoiceFigures.discount, tax: invoiceFigures.tax, total: invoiceFigures.total },
    { discount: ledgerTotals.discount, tax: ledgerTotals.tax, total: ledgerTotals.total }
  );
  assert.equal(invoiceFigures.rows[0].gstPercent, 5);
  assert.equal(invoiceFigures.rows[0].lineTax, 45);
});

test('invoice treats a decimal gstRate as a decimal rate, matching the tax module', () => {
  const figures = invoice.computeInvoiceFigures({
    items: [{ name: 'Rice', price: 100, qty: 1, gstRate: 0.05 }],
    coupon: ''
  });

  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.rows[0].lineTax, 5);
  assert.equal(figures.tax, 5);
});

test('invoice matches a valid flat coupon and taxes the discounted amount', () => {
  const items = [{ name: 'Staples bundle', price: 300, qty: 1 }];
  const ledgerTotals = pricing.computeTotals(items, 'FLAT50');
  const invoiceFigures = invoice.computeInvoiceFigures({
    items,
    coupon: 'FLAT50',
    tax: ledgerTotals.tax,
    total: ledgerTotals.total
  });

  assert.deepEqual(
    { discount: ledgerTotals.discount, tax: ledgerTotals.tax, total: ledgerTotals.total },
    { discount: 50, tax: 45, total: 295 }
  );
  assert.deepEqual(
    { discount: invoiceFigures.discount, tax: invoiceFigures.tax, total: invoiceFigures.total },
    { discount: ledgerTotals.discount, tax: ledgerTotals.tax, total: ledgerTotals.total }
  );
});

test('reconciliation flags tax-only variance but reports zero total delta', () => {
  const result = reports.getGstReconciliation({
    orders: [{
      id: 1001,
      date: '01/01/2022',
      customer: 'Walk-in',
      items: [{ name: 'Small item', price: 50, qty: 1, gstRate: 18 }],
      coupon: '',
      tax: 0,
      total: 59
    }]
  });

  assert.equal(result.mismatchCount, 1);
  assert.equal(result.rows[0].delta, 0);
  assert.equal(result.rows[0].invoiceTax, 9);
  assert.equal(result.rows[0].ledgerTax, 0);
  assert.equal(result.rows[0].matched, false);
  assert.equal(result.totalDelta, 0);
});
