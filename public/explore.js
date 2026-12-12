// Static classroom examples. Keep the two comparison columns in the same order.
const products = [
  ['Savings account', 'Deposits', 'Everyday cash', 'Check withdrawal limits and fees.'],
  ['Fixed deposit (FD)', 'Deposits', 'One deposit for a term', 'Check the rules for early withdrawal.'],
  ['Recurring deposit (RD)', 'Deposits', 'Regular deposits for a term', 'Check missed instalment charges.'],
  ['Public Provident Fund (PPF)', 'Other', 'Long-term savings', 'Check withdrawal and maturity rules.'],
  ['Mutual fund', 'Funds', 'Pooled investment', 'Check the holdings, expenses and risk level.'],
  ['Gold', 'Other', 'Exposure to gold prices', 'Compare storage and trading costs.'],
  ['Exchange-traded fund (ETF)', 'Funds', 'Fund units traded on an exchange', 'Check trading costs and the underlying assets.']
];

function compareProducts() {
  const category = $('product-category').value;
  const options = products.filter(product => !category || product[1] === category);
  const columns = $('comparison');
  columns.replaceChildren();
  for (const index of [0, 1]) {
    const card = element('article');
    const label = element('label', index === 0 ? 'First product' : 'Second product');
    const select = element('select');
    for (const [name] of options) select.add(new Option(name));
    select.selectedIndex = index;
    const details = element('div');
    function showDetails() {
      const [name, , purpose, question] = options[select.selectedIndex];
      details.replaceChildren(row(name, purpose), element('p', question));
    }
    select.onchange = showDetails;
    showDetails();
    label.append(select);
    card.append(label, details);
    columns.append(card);
  }
}

const examples = {
  'Campus Equity ETF': [100, 102, 98, 103, 106],
  'Sample Gold ETF': [200, 202, 201, 200, 203],
  'Example Bond ETF': [90, 90, 91, 92, 92]
};

function showMarket(name) {
  const prices = examples[name];
  const returns = prices.slice(1).map((price, i) => price / prices[i] - 1);
  const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length;
  const variance = returns.reduce((sum, value) => sum + (value - mean) ** 2, 0) / returns.length;
  const volatility = (Math.sqrt(variance) * 100).toFixed(2);
  $('market-detail').replaceChildren(row(name + ' · ₹' + prices.at(-1), 'Demo prices (₹) · ' + prices.join(' → ')),
    element('p', 'Daily volatility over four returns: ' + volatility + '%'));
}

function searchMarket() {
  const query = $('market-search').value.trim().toLowerCase();
  const names = Object.keys(examples).filter(name => name.toLowerCase().includes(query));
  $('market-list').replaceChildren(...names.map(name => button(name, () => showMarket(name))));
  if (names.length) showMarket(names[0]);
  else $('market-detail').textContent = 'No matching demo instruments.';
}

function explore() {
  $('product-category').onchange = compareProducts;
  $('market-search').oninput = searchMarket;
  compareProducts();
  searchMarket();
}
