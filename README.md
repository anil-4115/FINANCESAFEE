# FinanceSafe

FinanceSafe is a financial-safety and spending tracker for a college demonstration. This repository (**FINANCESAFEE**, with two E’s) is a simpler rebuild of the [original FinanceSafe](https://github.com/anil-4115/FinanceSafe).

**Stack:** Node.js, Express, MongoDB, HTML, CSS and plain JavaScript. There is one Node process, one website origin and no frontend build step.

## Classroom quick start

Install Node 22 or newer and start MongoDB Community Server on the default local port. From the repository folder run:

```sh
npm ci
node scripts/demo.js
```

Open [FinanceSafe on this computer](http://127.0.0.1:3030). Create a fictional account with ₹19,000 monthly income. The demo bypasses environment files and connects only to local MongoDB. Each launch creates a fresh random database. Ctrl+C requests cleanup of that database. A forced shutdown can leave the temporary database on disk.

On Windows, open the inner directory containing both `package.json` and `scripts/demo.js`. If PowerShell blocks `npm.ps1`, run `npm.cmd ci` instead, then run the Node command above. The demo only uses local MongoDB; no Atlas credentials are required.

Open the [viva guide](VIVA_GUIDE.md) for the presentation and the [project diary](docs/PROJECT_DIARY.md) for test evidence.

## What works

- **Accounts:** register, sign in and sign out. Each account sees only its own data.
- **Scam scanner:** paste a message or link, see a risk level and why each rule matched. It never opens links or stores the raw message.
- **Transactions:** add, view, edit and delete income or expenses; unusual expenses can generate review alerts.
- **Dashboard:** monthly income, spending, net total, category breakdown, alerts and a simple app-level safety score.
- **Budgets and goals:** category limits, spending-versus-budget indicators and savings goals with editable progress.
- **Tools and learning:** hypothetical savings calculator, private incident log and a short safety quiz.

The original's learned fraud model, chatbot, CSV import and personalized investment recommendations are not ported in this teaching version. The scanner is **rule-based**, and a low score does not prove that a message is safe. The app neither moves money nor files an incident with a bank.

## Get it running on Windows

1. Install **Node.js 22 or newer** and have either a local MongoDB server or a MongoDB Atlas database.
2. Open PowerShell in the project folder.

```powershell
npm ci
Copy-Item .env.example .env
```

3. Open `.env` in VS Code. The example URI works with a default local MongoDB listening on port 27017. For Atlas, use your own **Drivers** connection string, database user credentials and allowed client IP. Keep the URI in `.env`; never put it in GitHub, the frontend or screenshots.
4. Start and open the app:

```powershell
npm start
```

- Browser: http://localhost:3000
- API health: http://localhost:3000/api/health
- Development reload: `npm run dev`

Use the Node URL, not VS Code Live Server. Express serves the frontend and API together, so the cookie and API calls work on the same origin. If the app cannot start, check that MongoDB is running or your Atlas URI, IP access rule and database user are correct. For a hosted HTTPS environment, set `NODE_ENV=production` so the session cookie is Secure. Configure any proxy explicitly; `TRUST_ONE_PROXY=true` is only for a deployment with exactly one trusted proxy.

## First demo

1. Create a test account using fake details.
2. Open **Scam scanner**, click **KYC example**, then **Check warning signs**. The bundled example scores **75/100, Critical**, with four reasons.
3. Add three current-month expenses of **₹400, ₹450 and ₹500**, then one of **₹2,500**, all under Food. The last expense is flagged for review. Mark it reviewed on the Overview tab.
4. Set a Food budget of **₹1,500** and show the over-limit indicator. Add and update a savings goal.
5. Sign out. Nothing you entered should be visible without signing back in.

## Study the code

Read [VIVA_GUIDE.md](VIVA_GUIDE.md) in order: browser form → API route → logic → database → response. It has the full workflow, request/response examples, file-by-file notes and teacher questions.

```text
server.js              Starts Node and connects MongoDB
src/app.js             Express middleware, routes and static frontend
src/db.js              MongoDB collections and indexes
src/routes/auth.js      Accounts, password hashing and sessions
src/routes/finance.js   Finance and safety routes, validation, MongoDB queries
src/safety.js           Explainable scoring, summaries and calculations
public/index.html       Page structure and forms
public/styles.css       Responsive visual layout
public/app.js           Form handlers, API calls and rendering
test/                  Unit and integration tests
```

## Tests

```powershell
npm test
$env:TEST_MONGODB_URI = "mongodb://127.0.0.1:27017"
npm run test:integration
```

The integration suite creates and drops its own temporary test database. Use a **test MongoDB instance**, not your production URI. It covers registration and sign-in, protected endpoints, account isolation, the scanner, transactions and alerts, budgets, goals, the simulator, incident logging and the quiz.

Educational demo only. Use synthetic data, not bank credentials, passwords from another service, OTPs, account numbers or real statements.

## Production hosting

See [DEPLOY.md](DEPLOY.md) for deploying Express on Render, the static frontend on Vercel and the database on MongoDB Atlas. Never commit your Atlas URI.
