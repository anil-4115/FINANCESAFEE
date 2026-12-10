// These rules flag warning signs, not proven fraud. No URL is opened or fetched.
const rules = [
  [/\b(?:otp|one[- ]time (?:code|password)|upi pin|cvv)\b/i, 'Mentions a secret such as an OTP, UPI PIN or CVV', 30],
  [/\b(?:share|send|enter|provide|reveal|confirm)\b/i, 'Asks you to supply or confirm information', 12],
  [/\b(?:urgent|immediately|today only|within \d+ minutes?)\b/i, 'Pressures you to act quickly', 15],
  [/\b(?:kyc|account.{0,30}(?:blocked|suspended|frozen))\b/i, 'Uses account or KYC verification as a reason', 18],
  [/\b(?:lottery|prize|processing fee|guaranteed returns?)\b/i, 'Promises a reward, asks for a fee, or guarantees returns', 20],
  [/\b(?:remote access|screen shar(?:e|ing)|anydesk|teamviewer)\b/i, 'Mentions remote access or screen sharing', 30]
];

function scanMessage(message) {
  const reasons = [];
  for (const [pattern, reason, points] of rules) {
    if (pattern.test(message)) reasons.push({ reason, points });
  }
  const links = message.match(/(?:https?:\/\/|www\.)[^\s<>"']+/gi) || [];
  if (links.length) reasons.push({ reason: 'Contains a link; its destination was not verified', points: 8 });
  const obscured = links.some(link => {
    try {
      const url = new URL(link.startsWith('www.') ? 'https://' + link : link);
      return Boolean(url.username || url.password)
        || /^(?:bit\.ly|tinyurl\.com|t\.co)$/i.test(url.hostname)
        || /(^|\.)xn--/.test(url.hostname)
        || /^\d+(?:\.\d+){3}$/.test(url.hostname);
    } catch { return true; }
  });
  if (obscured) reasons.push({ reason: 'A link uses an obscured or unusual address', points: 15 });
  const score = Math.min(100, reasons.reduce((total, rule) => total + rule.points, 0));
  const level = score >= 75 ? 'Critical' : score >= 45 ? 'High' : score >= 25 ? 'Review' : 'Low';
  return {
    score, level, reasons,
    advice: score >= 25
      ? 'Do not share codes or use the link. Verify the request through the official app or a trusted number.'
      : 'Few warning signs were found. This does not mean the message is safe; verify unexpected requests independently.'
  };
}

// Edit these two values to change the rule and its on-screen explanation.
const expenseMultiplier = 3;
const minimumIncreaseRupees = 500;

function transactionRisk(amount, type, recentExpenses) {
  if (type !== 'expense' || recentExpenses.length < 3) return { flagged: false, reason: '' };
  const average = recentExpenses.reduce((total, entry) => total + entry.amount, 0) / recentExpenses.length;
  return amount >= average * expenseMultiplier && amount - average >= minimumIncreaseRupees * 100
    ? { flagged: true, reason: `At least ${expenseMultiplier}× your recent average expense and ₹${minimumIncreaseRupees} above it.` }
    : { flagged: false, reason: '' };
}

function monthKey() { return new Date().toISOString().slice(0, 7); }

function summarize(transactions, budgets, month = monthKey()) {
  const current = transactions.filter(entry => entry.date.startsWith(month));
  const spending = {};
  let income = 0;
  let expense = 0;
  for (const entry of current) {
    if (entry.type === 'income') income += entry.amount;
    else {
      expense += entry.amount;
      spending[entry.category] = (spending[entry.category] || 0) + entry.amount;
    }
  }
  const flagged = current.filter(entry => entry.flagged).length;
  const budgetStatus = budgets.map(({ category, limit }) => ({ category, limit, spent: spending[category] || 0 }));
  const overBudget = budgetStatus.filter(item => item.spent > item.limit).length;
  const score = current.length
    ? Math.max(0, 100 - flagged * 15 - overBudget * 10 - (expense > income ? 15 : 0))
    : null;
  return { month, income, expense, balance: income - expense, flagged, spending, budgetStatus, score };
}

function simulate(principal, monthly, annualReturn, months) {
  let balance = principal;
  const rate = annualReturn / 100 / 12;
  for (let i = 0; i < months; i++) balance = balance * (1 + rate) + monthly;
  return { finalAmount: Math.round(balance), contributed: principal + monthly * months };
}

module.exports = { scanMessage, transactionRisk, summarize, simulate, monthKey };
