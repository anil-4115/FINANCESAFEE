// The browser only displays data. Express validates it, and MongoDB stores it.
const $ = id => document.getElementById(id);
const money = paise => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100);
const formData = form => Object.fromEntries(new FormData(form));
const pages = Array.from(document.querySelectorAll('.page'));
let page = 'scanner';
let mode = 'login';
let editing = null;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(text, action, className = 'quiet') {
  const node = element('button', text, className);
  node.type = 'button';
  node.addEventListener('click', () => run(action, node));
  return node;
}
function status(message, error = false) {
  $('status').hidden = !message;
  $('status').textContent = message;
  $('status').className = error ? 'error' : '';
  if (error && message) $('status').scrollIntoView({ block: 'nearest' });
}
async function run(action, control) {
  try {
    if (control) control.disabled = true;
    status('');
    await action();
  } catch (error) {
    status(error.message, true);
  } finally {
    if (control) control.disabled = false;
  }
}
async function api(path, method = 'GET', body = {}) {
  const options = method === 'GET' ? {} : {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  };
  const res = await fetch('/api' + path, options);
  if (res.status === 204) return;
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/')) showLogin();
    throw new Error(data.error || 'Request failed.');
  }
  return data;
}
function onSubmit(id, action) {
  $(id).addEventListener('submit', event => {
    event.preventDefault();
    run(() => action(event.currentTarget), event.submitter);
  });
}
function row(title, description, actions = []) {
  const item = element('div', undefined, 'row');
  item.append(element('strong', title), element('p', description, 'muted'));
  if (actions.length) {
    const group = element('div', undefined, 'actions');
    group.append(...actions);
    item.append(group);
  }
  return item;
}
function list(id, values, render, empty) {
  $(id).replaceChildren(...(values.length ? values.map(render) : [element('p', empty, 'muted')]));
}
function showLogin() {
  $('workspace').hidden = true;
  $('account').hidden = true;
  $('auth').hidden = false;
  $('account-name').textContent = '';
  $('review-filter').value = 'all';
  $('type-filter').value = '';
  $('month-filter').value = '';
  $('auth-form').reset();
  for (const form of document.querySelectorAll('#workspace form')) form.reset();
  $('market-search').value = '';
  $('product-category').value = '';
  setMode('login');
  $('surplus').textContent = '';
  $('scan-result').hidden = true;
  $('scan-result').replaceChildren();
  $('sim-result').textContent = '';
  $('quiz-result').replaceChildren();
  for (const id of ['metrics','spending','alerts','scans','transaction-list','budgets','goals','reports','questions']) $(id).replaceChildren();
  resetTransaction();
}
async function enter(user) {
  $('auth-form').reset();
  $('auth').hidden = true;
  $('workspace').hidden = false;
  $('account').hidden = false;
  $('account-name').textContent = user.name;
  const config = await api('/config');
  for (const select of document.querySelectorAll('[data-options]')) {
    select.replaceChildren(...config[select.dataset.options].map(value => new Option(value, value)));
  }
  resetTransaction();
  await navigate('scanner');
}
function setMode(nextMode) {
  mode = nextMode;
  const register = mode === 'register';
  $('income-field').hidden = !register;
  $('auth-form').elements.monthlyIncome.disabled = !register;
  $('name-field').hidden = !register;
  $('auth-form').elements.name.required = register;
  $('auth-form').elements.password.autocomplete = register ? 'new-password' : 'current-password';
  $('login-mode').setAttribute('aria-pressed', String(!register));
  $('register-mode').setAttribute('aria-pressed', String(register));
  $('auth-submit').textContent = register ? 'Create account' : 'Sign in';
  status('');
}
$('login-mode').addEventListener('click', () => setMode('login'));
$('register-mode').addEventListener('click', () => setMode('register'));
onSubmit('auth-form', async form => enter(await api('/auth/' + mode, 'POST', formData(form))));
$('logout').addEventListener('click', () => run(async () => {
  await api('/auth/logout', 'POST');
  showLogin();
  status('Signed out.');
}, $('logout')));

async function navigate(nextPage) {
  page = nextPage;
  for (const item of pages) item.hidden = item.id !== nextPage;
  for (const control of $('navigation').querySelectorAll('button')) {
    if (control.dataset.page === nextPage) control.setAttribute('aria-current', 'page');
    else control.removeAttribute('aria-current');
  }
  await loaders[nextPage]();
}
$('navigation').addEventListener('click', event => {
  const target = event.target.closest('[data-page]');
  if (target) run(() => navigate(target.dataset.page), target);
});
function meterRow(label, amount, limit) {
  const item = row(label, money(amount) + (limit == null ? '' : ' / ' + money(limit)));
  const progress = element('progress');
  progress.max = Math.max(1, limit || 0);
  progress.value = Math.min(amount, progress.max);
  progress.setAttribute('aria-label', label);
  item.append(progress);
  if (limit != null && amount > limit) item.append(element('small', 'Over limit', 'warning'));
  return item;
}
async function dashboard() {
  const data = await api('/dashboard');
  if (page !== 'dashboard') return;
  const metrics = [
    ['Month', data.month], ['Income', money(data.income)], ['Spending', money(data.expense)],
    ['Net this month', money(data.balance)], ['Safety score', data.score == null ? 'Not yet scored' : data.score + '/100']
  ];
  list('metrics', metrics, ([label, value]) => {
    const item = element('div', undefined, 'metric');
    item.append(element('span', label), element('strong', value));
    return item;
  }, '');
  const spending = Object.entries(data.spending).sort((a, b) => b[1] - a[1]);
  list('spending', spending, ([label, value]) => meterRow(label, value, data.expense), 'No expenses this month.');
  list('alerts', data.alerts, item => row(item.merchant + ' · ' + money(item.amount), item.reason, [
    button('Mark reviewed', async () => {
      await api('/transactions/' + item._id + '/review', 'PATCH');
      await dashboard();
    })
  ]), 'No transaction alerts to review this month.');
}
async function scanHistory() {
  const data = await api('/scans');
  list('scans', data, item => row(item.level + ' · ' + item.score + '/100',
    new Date(item.createdAt).toLocaleString() + ' · ' + item.reasons.length + ' warning sign(s).'), 'No scans yet.');
}
const scanInput = $('scan-form').elements.message;
scanInput.addEventListener('input', () => { $('scan-result').hidden = true; });
function loadExample(message) {
  scanInput.value = message;
  $('scan-result').hidden = true;
  scanInput.focus();
}
$('sample-message').onclick = () => loadExample('Urgent KYC notice. Confirm your OTP immediately to avoid a blocked account.');
$('grant-example').onclick = () => loadExample('Pay a booking fee to release your scholarship.');
$('notice-example').onclick = () => loadExample('The scholarship office opens at 10 on Monday.');
onSubmit('scan-form', async form => {
  const message = scanInput.value;
  const result = await api('/scans', 'POST', formData(form));
  if (scanInput.value !== message) return;
  const box = $('scan-result');
  box.classList.toggle('attention', result.score >= 25);
  box.hidden = false;
  const reasons = element('ul');
  for (const finding of result.reasons) reasons.append(element('li', finding.reason + ' (+' + finding.points + ')'));
  box.replaceChildren(element('h3', result.level + ' · ' + result.score + '/100'),
    result.reasons.length ? reasons : element('p', 'No listed warning signs matched.'), element('strong', 'What to do next'), element('p', result.advice));
  await scanHistory();
});

function syncTransactionCategories() {
  const fields = $('transaction-form').elements;
  for (const option of fields.category.options) {
    option.disabled = option.value !== 'Other' && (fields.type.value === 'income') !== (option.value === 'Salary');
  }
  if (fields.category.selectedOptions[0]?.disabled) {
    fields.category.value = fields.type.value === 'income' ? 'Salary' : 'Food';
  }
}
$('transaction-form').elements.type.addEventListener('change', syncTransactionCategories);

function resetTransaction() {
  editing = null;
  $('preset-field').hidden = false;
  $('expense-preset').value = '';
  $('transaction-form').reset();
  syncTransactionCategories();
  const now = new Date();
  $('transaction-form').elements.date.value = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  $('transaction-heading').textContent = 'Add a transaction';
  $('transaction-submit').textContent = 'Add transaction';
  $('cancel-edit').hidden = true;
}
$('cancel-edit').addEventListener('click', resetTransaction);
$('expense-preset').addEventListener('change', event => {
  const option = event.target.selectedOptions[0];
  if (!option.value) return;
  const fields = $('transaction-form').elements;
  fields.merchant.value = option.textContent.split(' · ')[0];
  fields.amount.value = option.value;
  fields.type.value = 'expense';
  syncTransactionCategories();
  fields.category.value = 'Food';
});

function editTransaction(item) {
  $('preset-field').hidden = true;
  editing = item._id;
  const input = $('transaction-form').elements;
  for (const field of ['merchant','date','type','category']) input[field].value = item[field];
  syncTransactionCategories();
  input.amount.value = (item.amount / 100).toFixed(2);
  $('transaction-heading').textContent = 'Edit transaction';
  $('transaction-submit').textContent = 'Save changes';
  $('cancel-edit').hidden = false;
  input.merchant.focus();
}
async function transactions() {
  const params = new URLSearchParams();
  if ($('type-filter').value) params.set('type', $('type-filter').value);
  if ($('month-filter').value) params.set('month', $('month-filter').value);
  const filter = $('review-filter').value;
  if (filter !== 'all') params.set('flagged', String(filter !== 'clear'));
  const data = await api('/transactions?' + params);
  const visible = ['pending', 'reviewed'].includes(filter) ? data.filter(item =>
    Boolean(item.reviewed) === (filter === 'reviewed')) : data;
  list('transaction-list', visible, item => row(item.merchant + ' · ' + money(item.amount),
    item.date + ' · ' + item.category + ' · ' + item.type +
      (item.flagged ? (item.reviewed ? ' · Reviewed: ' : ' · Review: ') + item.reason : ''), [
      button('Edit', () => editTransaction(item)),
      button('Delete', async () => {
        if (!confirm('Delete this transaction?')) return;
        await api('/transactions/' + item._id, 'DELETE');
        if (editing === item._id) resetTransaction();
        await transactions();
      })
    ]), filter === 'all' ? 'No transactions yet.' : 'No matching records among your latest 100 transactions.');
}
for (const id of ['review-filter', 'type-filter', 'month-filter']) {
  $(id).addEventListener('change', () => run(transactions));
}
onSubmit('transaction-form', async form => {
  await api(editing ? '/transactions/' + editing : '/transactions', editing ? 'PUT' : 'POST', formData(form));
  resetTransaction();
  await transactions();
  status('Transaction saved.');
});

function displayProfile(profile) {
  const fields = $('profile-form').elements;
  for (const key of ['income', 'expenses', 'savings', 'investments']) {
    fields[key].value = profile[key] == null ? '' : profile[key] / 100;
  }
  fields.risk.value = profile.risk || '';
  $('surplus').textContent = profile.income != null && profile.expenses != null
    ? 'Planned monthly balance: ' + money(profile.income - profile.expenses) : '';
}
onSubmit('profile-form', async form => {
  displayProfile(await api('/profile', 'PUT', formData(form)));
  status('Profile saved.');
});
async function planning() {
  await Promise.all([refreshPlans(), api('/profile').then(displayProfile)]);
}
async function refreshPlans() {
  const [summary, goals] = await Promise.all([api('/dashboard'), api('/goals')]);
  list('budgets', summary.budgetStatus, item => {
    const card = meterRow(item.category, item.spent, item.limit);
    card.append(button('Remove', async () => {
      if (!confirm('Remove this budget limit?')) return;
      await api('/budgets/' + encodeURIComponent(item.category), 'DELETE');
      await refreshPlans();
    }));
    return card;
  }, 'Save a category limit to start tracking it.');
  list('goals', goals, item => {
    const card = meterRow(item.name, item.saved, item.target);
    card.append(element('p', 'Target date: ' + item.deadline, 'muted'));
    const remaining = Math.max(0, item.target - item.saved);
    if (!remaining) card.append(element('strong', 'Goal reached'));
    else if (item.monthly) {
      const months = Math.ceil(remaining / item.monthly);
      card.append(element('p', money(remaining) + ' remaining · ' + months + ' monthly deposits at ' + money(item.monthly)));
    }
    const input = element('input');
    input.type = 'number';
    input.min = '0';
    input.step = '0.01';
    input.value = (item.saved / 100).toFixed(2);
    input.setAttribute('aria-label', 'Saved amount for ' + item.name);
    const actions = element('div', undefined, 'actions');
    actions.append(input, button('Update saved', async () => {
      await api('/goals/' + item._id, 'PATCH', { saved: input.value });
      await refreshPlans();
    }), button('Delete', async () => {
      if (!confirm('Delete this goal?')) return;
      await api('/goals/' + item._id, 'DELETE');
      await refreshPlans();
    }));
    card.append(actions);
    return card;
  }, 'No goals yet.');
}
onSubmit('budget-form', async form => {
  await api('/budgets', 'PUT', formData(form));
  form.reset();
  await refreshPlans();
  status('Budget saved.');
});
onSubmit('goal-form', async form => {
  await api('/goals', 'POST', formData(form));
  form.reset();
  await refreshPlans();
  status('Goal added.');
});

async function reports() {
  const data = await api('/reports');
  list('reports', data, item => row(item.type, item.channel + ' · ' + new Date(item.createdAt).toLocaleDateString()), 'Nothing logged yet.');
}
async function quiz() {
  const data = await api('/quiz');
  list('questions', data, ({ question, choices }, index) => {
    const fieldset = element('fieldset');
    fieldset.append(element('legend', (index + 1) + '. ' + question));
    choices.forEach((choice, option) => {
      const label = element('label');
      const radio = element('input');
      Object.assign(radio, { type: 'radio', name: 'q' + index, value: String(option), required: true });
      label.append(radio, element('span', choice));
      fieldset.append(label);
    });
    return fieldset;
  }, '');
}
onSubmit('report-form', async form => {
  const result = await api('/reports', 'POST', formData(form));
  await reports();
  status(result.message);
});
onSubmit('sim-form', async form => {
  const result = await api('/simulator', 'POST', formData(form));
  $('sim-result').textContent = 'Estimated ending value ' + money(result.finalAmount) + ' · Amount contributed ' + money(result.contributed) + '.';
});
onSubmit('quiz-form', async form => {
  const answers = Object.values(formData(form)).map(Number);
  const result = await api('/quiz', 'POST', { answers });
  $('quiz-result').replaceChildren(element('strong', result.score + ' / ' + result.total),
    ...result.results.map(item => element('p', (item.correct ? 'Correct: ' : 'Review: ') + item.explanation)));
});
const loaders = { explore, dashboard, scanner: scanHistory, transactions, planning, tools: async () => { await Promise.all([reports(), quiz()]); } };
fetch('/api/me').then(async res => {
  if (!res.ok) {
    showLogin();
    if (res.status !== 401) status('Could not load the workspace. Try again.', true);
    return;
  }
  await enter(await res.json());
}).catch(() => {
  showLogin();
  status('Could not connect to FinanceSafe. Try again.', true);
});
