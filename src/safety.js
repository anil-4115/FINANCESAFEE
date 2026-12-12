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
  // Only exempt a whole protective notice. A second request still needs checking.
  const protectiveNotice = /^(?:the scholarship office will |we will )?(?:never|do not) (?:ask you to )?share (?:your )?otp[.!]?$/i.test(message.trim());
  for (const [pattern, reason, points] of rules) {
    if (protectiveNotice) break;
    if (pattern.test(message)) reasons.push({ reason, points });
  }
  const request = message.replace(/\b(?:never|do not|don’t|don't)\s+(?:pay|transfer|deposit)\b/gi, '');
  const studentOffer = /\b(scholarship|placement|internship|job offer)\b/i.test(message);
  const advanceFee = /\b(pay|transfer|deposit)\b.{0,45}\b(fee|deposit|advance|release|reserve)\b/i.test(request);
  if (studentOffer && advanceFee) {
    reasons.push({ reason: 'Possible request for money before a scholarship or placement', points: 35 });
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
    advice: studentOffer && advanceFee
      ? 'Pause before paying. Check the offer directly with your college office using its published contact details.'
      : score >= 25
      ? 'Do not share codes or use the link. Verify the request through the official app or a trusted number.'
      : 'Few warning signs were found. This does not mean the message is safe; verify unexpected requests independently.'
  };
}

const largeExpenseRupees = 10000;
const expenseMultiplier = 3;

function transactionRisk(amount, type, recentExpenses, monthlyIncome, duplicate = false) {
  const reasons = [];
  if (type === 'expense') {
    if (amount >= largeExpenseRupees * 100) reasons.push('Expense is at least ₹' + largeExpenseRupees.toLocaleString('en-IN') + '.');
    if (monthlyIncome != null && amount * 2 > monthlyIncome) reasons.push('Above 50% of your monthly income.');
    if (duplicate) reasons.push('Matching expense recorded within five minutes.');
    const total = recentExpenses.reduce((sum, entry) => sum + entry.amount, 0);
    if (recentExpenses.length >= 3 && amount * recentExpenses.length > expenseMultiplier * total) {
      reasons.push('Above ' + expenseMultiplier + '× your recent average expense.');
    }
  }
  return { flagged: reasons.length > 0, reasons, reason: reasons.join(' ') };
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
