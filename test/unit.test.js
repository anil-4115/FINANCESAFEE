const { test } = require('node:test');
const assert = require('node:assert/strict');
const { scanMessage, transactionRisk, summarize, simulate } = require('../src/safety');
const { money, date } = require('../src/routes/finance');

test('ordinary text yields a low signal, not a guarantee', () => {
  const result = scanMessage('Your receipt is ready in the app.');
  assert.equal(result.level, 'Low');
  assert.match(result.advice, /does not mean/);
});
test('sample KYC pressure explains a critical score', () => {
  const result = scanMessage('Urgent KYC notice: confirm your OTP immediately to avoid a blocked account.');
  assert.equal(result.level, 'Critical');
  assert.equal(result.score, 75);
  assert.equal(result.reasons.length, 4);
});
test('short links and links with an unusual hostname are flagged without fetching', () => {
  assert.match(scanMessage('See https://bit.ly/example').reasons[1].reason, /unusual/);
  assert.match(scanMessage('See https://xn--example.invalid/').reasons[1].reason, /unusual/);
});
test('anomaly requires expense, three examples and an amount clearly above baseline', () => {
  const history = [{ amount: 40000 }, { amount: 45000 }, { amount: 50000 }];
  assert.equal(transactionRisk(250000, 'expense', history).flagged, true);
  assert.equal(transactionRisk(250000, 'income', history).flagged, false);
  assert.equal(transactionRisk(250000, 'expense', history.slice(0, 2)).flagged, false);
  assert.equal(transactionRisk(50000, 'expense', history).flagged, false);
});
test('monthly totals ignore older records and explain health deductions', () => {
  const sample = [
    { date: '2026-12-03', type: 'income', amount: 100000 },
    { date: '2026-12-04', type: 'expense', category: 'Food', amount: 120000, flagged: true },
    { date: '2026-11-04', type: 'expense', category: 'Food', amount: 70000 }
  ];
  const overview = summarize(sample, [{ category: 'Food', limit: 90000 }], '2026-12');
  assert.deepEqual([overview.income, overview.expense, overview.balance, overview.flagged, overview.score],
    [100000, 120000, -20000, 1, 60]);
  assert.equal(summarize([], [], '2026-12').score, null);
});
test('zero-rate savings projection equals starting amount plus deposits', () => {
  assert.deepEqual(simulate(100000, 50000, 0, 12), { finalAmount: 700000, contributed: 700000 });
});
test('currency input is stored as paise and rejects unexpected types', () => {
  assert.equal(money('19.06', 'Amount'), 1906);
  for (const input of ['1.001', -1, 0, {}, null, '1e3']) assert.throws(() => money(input, 'Amount'));
});
test('dates must be valid calendar dates', () => {
  assert.equal(date('2024-02-29'), '2024-02-29');
  assert.throws(() => date('2026-02-29'));
  assert.throws(() => date('2026-12-32'));
});

test('expense rules use exact thresholds and accumulate independent reasons', () => {
  const risk = (amount, history = [], income, duplicate) => transactionRisk(amount, 'expense', history, income, duplicate);
  const baseline = Array(3).fill({ amount: 10000 });
  assert.equal(risk(999999).flagged, false);
  assert.equal(risk(1000000).reasons.length, 1);
  assert.equal(risk(50000, [], 100000).flagged, false);
  assert.equal(risk(50001, [], 100000).reasons.length, 1);
  assert.equal(risk(30000, baseline).flagged, false);
  assert.equal(risk(30001, baseline).reasons.length, 1);
  assert.equal(risk(999999, baseline.slice(1), null).flagged, false);
  assert.equal(risk(1000000, baseline, 100000, true).reasons.length, 4);
  assert.equal(transactionRisk(1000000, 'income', baseline, 1, true).flagged, false);
});

test('student advance fees trigger review and a protective notice stays low', () => {
  assert.equal(scanMessage('Pay a booking fee to reserve your internship.').level, 'Review');
  assert.equal(scanMessage('Never pay a booking fee for an internship.').level, 'Low');
  assert.equal(scanMessage('Scholarship applications close tomorrow.').level, 'Low');
});

test('a standalone OTP reminder differs from a request for a code', () => {
  assert.equal(scanMessage('The scholarship office will never ask you to share your OTP.').score, 0);
  assert.equal(scanMessage('Share your OTP.').level, 'Review');
  assert.ok(scanMessage('Never share your OTP. Send it to us now.').score >= 25);
});
