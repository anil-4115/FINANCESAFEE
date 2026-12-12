# FinanceSafe: code walkthrough and viva guide

## 1. How to introduce the project

“FinanceSafe helps users spot warning signs in suspicious messages and track their spending. The frontend runs in a browser using HTML, CSS and JavaScript. Express receives the requests, checks inputs and calculates results. MongoDB stores each account’s data. The user sees why something was flagged instead of getting only a number.”

### Architecture

```text
User
  ↓ enters values
HTML form + browser JavaScript
  ↓ fetch('/api/...') with JSON and session cookie
Express middleware → authentication → route → validation and logic
                                              ↓
                                        MongoDB collection
                                              ↓
Browser renders the result ← Express sends JSON
```

The same Express app serves the static files and the APIs. This removes a separate frontend server and most CORS setup. In viva, distinguish **Node.js** (JavaScript runtime), **Express** (HTTP routing and middleware) and **MongoDB** (persistent document database).

## 2. Read the files in this order

1. `server.js` is the entry point. It reads `.env`, validates the port, awaits the MongoDB connection and then starts listening. Starting after the database connects avoids accepting requests the app cannot handle. Signals close the server and database client.
2. `src/db.js` creates a single MongoDB client and returns collection handles. One connection pool serves all requests. Indexes keep emails unique, expire old session records and improve per-user lookups.
3. `src/app.js` creates Express. In order, it sets browser security headers, requires JSON for API writes, parses JSON with a size limit, attaches auth routes, protects the other API routes and serves `public/`. The last error handler returns predictable JSON for failures. Express 5 passes rejected async handlers to that error handler.
4. `public/index.html` contains the forms. Inspect the `name` attribute on any input: that is the key sent in JSON. The Overview, Scanner, Transactions, Planning and Tools sections are already in the page; navigation only shows the selected section.
5. `public/styles.css` styles the page and changes two-column sections to one column on small screens. CSS changes presentation and does not calculate risk or save records.
6. `public/app.js` connects the page to the backend. `onSubmit()` stops a full-page reload, `formData()` collects fields, `api()` sends a request, and the per-page functions display its result. `element()` and `row()` create DOM nodes; using `textContent` keeps user strings as text, not HTML.
7. `src/routes/auth.js` issues session cookies and implements `requireUser()`. `src/routes/finance.js` implements the protected endpoints. It contains input validators plus simple database queries. `src/safety.js` has calculations that take inputs and return results without reading a database or touching the browser.
8. `test/unit.test.js` checks the standalone calculations and validation. `test/integration.test.js` sends real HTTP requests to Express connected to MongoDB. Testing both is useful because a calculation can be correct even if the route is wired incorrectly.

## 3. Trace three workflows

### A. Register, sign in and own your data

1. `auth-form` sends name, email and password to `POST /api/auth/register`.
2. Express checks the name, email and password length. Email is normalized to lowercase. The unique index prevents duplicate records even if two registrations arrive together.
3. Node creates a random salt and uses `scrypt` to derive a password hash. The `users` collection stores the salt and hash, never the password.
4. Express creates a random session token. The browser receives it in an **HttpOnly** cookie and MongoDB stores only a SHA-256 digest of the token and its expiry. HttpOnly prevents ordinary page JavaScript from reading the cookie. SameSite Strict and JSON-only writes help restrict cross-site requests; production cookies require HTTPS.
5. When the browser calls an authenticated route, it automatically includes the cookie. `requireUser()` hashes the token, looks up a non-expired session and assigns the database user ID to `req.userId`. Queries must use that server-verified ID, not a user ID supplied by the browser.
6. Sign-in recalculates the password hash and compares it. Logout deletes that session record and clears the cookie. MongoDB's TTL index cleans up old sessions eventually; the application checks expiry immediately during each request.

### B. Scan a suspicious message

1. Press **Check warning signs**. `public/app.js` sends a JSON object like `{ "message": "Urgent KYC notice. Confirm your OTP immediately to avoid a blocked account." }` to `POST /api/scans`.
2. The route verifies the text is nonempty and at most 3,000 characters. It calls `scanMessage()`.
3. That function runs a list of regular expressions. Each matched rule contributes points once. The example matches an OTP mention (+30), confirmation request (+12), urgency (+15) and a KYC/account warning (+18): **75/100**. It does not contact any link or remote service.
4. Score bands: **Low** 0–24, **Review** 25–44, **High** 45–74, **Critical** 75–100. Repeated triggers cannot push the score above 100. Reasons and advice are returned with the score, so it is explainable.
5. MongoDB stores the result, date and owner in `scans`, but not the raw message. The browser displays reasons immediately and reloads the ten most recent scan summaries.

### C. Add an expense and follow it to the dashboard

1. Add an expense in the form. The browser sends **merchant**, **type**, **category**, **date** and **amount** to `POST /api/transactions`.
2. Express validates the fields and converts rupees to integer paise. For example, ₹19.06 becomes `1906`. Storing integers keeps totals from accumulating floating-point rounding errors.
3. The route loads up to 12 prior expenses with dates no later than the new entry. The spending-spike check needs at least three samples. With ₹400, ₹450 and ₹500, the mean is **₹450**. ₹2,500 exceeds **3 × ₹450 = ₹1,350**, so it is flagged. A flag indicates an unusual amount, not proven fraud.
4. The record is inserted into `transactions` and returned as JSON. Edit and delete include both the record ID and the signed-in user's ID in the query. Another account cannot edit a record just by guessing its ID.
5. The Overview calls `GET /api/dashboard`. It sums income and expenses for the current UTC month and groups expenses by category. Its safety score starts at 100, subtracts 15 per flagged transaction, 10 per exceeded category budget and 15 if spending exceeds income, then bottoms out at 0. A new account has no score.
6. Clicking **Mark reviewed** sets `reviewed: true` on a flagged record. It clears the alert from the review list without claiming the transaction is safe or erasing its original flag.

## 4. The other features

| Feature | Frontend → API | What happens |
| --- | --- | --- |
| Budgets | `PUT /api/budgets` | Saves a cap per user and category. MongoDB updates or inserts the record in one query; the dashboard compares this month’s spend with the cap. |
| Goals | `POST /api/goals`, `PATCH /api/goals/:id` | Saves target, saved amount and deadline; PATCH changes only saved amount. Progress is saved ÷ target. |
| Incident log | `POST /api/reports` | Saves a predefined channel and category under the user's account; the route does not send anything externally. |
| Safety quiz | `GET /api/quiz`, `POST /api/quiz` | Sends questions and choices, then scores submitted answers in Express. The initial response does not contain the key. |
| Simulator | `POST /api/simulator` | Each month, multiply the current amount by \(1 + \text{annual rate}/12\) using a decimal rate, then add the deposit at month-end. No result is persisted. It ignores taxes, fees and uncertainty, so it is a teaching calculation only. |

### Collections at a glance

- **users:** name, normalized email, salt, password hash, creation date.
- **sessions:** user ID, hashed token, expiry.
- **transactions:** user ID, merchant, type, category, date, amount in paise, flag reason and reviewed status.
- **scans:** user ID, score, level, explanations, advice, creation date; no raw input.
- **budgets:** user ID, category and limit in paise.
- **goals:** user ID, name, target and saved amounts in paise, deadline.
- **reports:** user ID, channel, category and creation date.

## 5. Questions the teacher may ask

- **Why Express instead of only JavaScript in the browser?** Express keeps validation, session checks and database credentials on the server. The browser cannot be trusted to enforce those rules.
- **What is middleware?** A function that runs during the request. `express.json()` parses the JSON; `requireUser()` checks the session before a protected route runs.
- **How do you protect one user's transactions from another user?** Session lookup sets `req.userId`. Update and delete queries filter by both that value and the target ID. Tests verify cross-account attempts cannot change another user's data.
- **Why separate routes and business logic?** Routes handle HTTP and database access. Standalone functions calculate results and can be tested without starting MongoDB.
- **Is this AI?** No. This revision uses transparent rules for text scoring and a simple threshold for unusual expenses. The original learned model was left out to keep the implementation teachable.
- **Is the risk score a probability?** No. It is a sum of rule weights. A high score means check the request, and a low score is not a guarantee.
- **What do the status codes mean?** 200 success, 201 created, 204 success without a body, 400 invalid data, 401 sign-in required, 404 missing or not yours, 409 email conflict and 429 too many attempts.
- **What are the next improvements?** Add paginated history, tested CSV import, stronger rate-limit storage for multi-server hosting, account recovery and model evaluation using consented or synthetic data. Add features one at a time and keep the old app untouched.

## 6. A short demo script

“First, I sign in. Next, I scan a sample KYC message. The system gives 75 because four rules matched and explains the four reasons. Then I add an unusually large expense. The backend compares it with earlier expenses, saves it in MongoDB and shows it on the dashboard. I finish by opening the route in VS Code and tracing the exact request, validation, database query and response.”

## 7. Teacher demonstration and live changes

Start with an empty synthetic account on the local test server. Open Transactions and choose Lunch, Groceries, Dinner, and Group dinner in that order. Click Add transaction after each selection. Selecting an example only fills the form, so you can change its amount before saving. Select Needs review to find the group dinner. Open Overview, explain the ₹450 baseline and mark the alert reviewed. Open Transactions again and select Reviewed flags to show the retained record.

| If your teacher asks you to change… | Open | What to do and how to see it |
|---|---|---|
| A button label or an example expense | `public/index.html` | Find “Lunch” in the Demo expense select. Edit its display text and option value together, save, and refresh. |
| The accent color | `public/styles.css` | Change `--mint` in the first rule, save, and refresh. The logo and accent text use this color. |
| The expense threshold | `src/safety.js` | Find `expenseMultiplier` and `largeExpenseRupees`. For example, set the multiplier to 2. With three ₹450 expenses, a new ₹1,000 expense now qualifies because it exceeds ₹900. Run the local server with `npm run dev` to restart on save. Use a fresh synthetic account for each comparison. |
| How an alert appears | `public/app.js` | Find `dashboard()` for Overview and `transactions()` for the latest records. Both read the reason saved by Express. |

Amounts are stored in paise. The rule converts the editable rupee threshold to paise before comparing. A rule change applies when a transaction is created or edited. Previously saved reasons remain visible on existing records. Run `npm test` after a rule edit and update boundary tests if the teacher changes the specification.

### Show four warnings on one expense

1. Register a fresh local demo account with monthly income **₹19,000**. A blank income skips the income comparison. The optional field appears only at signup.
2. Save the first three Food presets (₹400, ₹450 and ₹500). Choose Group dinner, change its amount to **₹10,000**, and save. It meets the large-expense threshold, exceeds half the income (₹9,500), and exceeds three times the baseline.
3. Within five minutes choose the same preset again, enter ₹10,000 again, and save. The second dinner now has all four reasons. Its updated baseline is ₹2,837.50 and three times that average is ₹8,512.50. Open Overview to review it, then use Transactions to find it by month, type or flag status.

For this implementation, a duplicate matches the same account, expense amount, category and merchant after trimming, collapsing spaces and ignoring case. Five minutes is inclusive and uses the server creation time even if the user changes the transaction date. Old records use their MongoDB ID timestamp when needed. The baseline uses the latest 12 expenses dated on or before the entry date with at least three samples. The row being edited is excluded. These matching and sampling choices fill details the original transcript left open. The four warnings accumulate and the expense is saved normally.

## 8. Demonstrate the assistant, planning and comparison

1. Sign in, choose Scholarship and check the message. Show the 35-point advance-payment warning. Select Class notice and check again. Both messages mention scholarships. Only the first asks for money. Open `src/safety.js` and find `studentOffer` and `advanceFee`. The score adds rule weights. The separate offline classifier experiment does not make this decision.
2. In Budgets & goals, enter a ₹12,000 target, ₹3,000 saved and ₹1,500 per month. In `public/app.js`, find `Math.ceil(remaining / item.monthly)`. The six deposits cover ₹9,000. Change the sample contribution to ₹2,000 on a second goal and explain why it takes five deposits. The estimate assumes regular contributions and ignores interest.
3. Compare a fixed deposit and recurring deposit in Explore & compare. In `public/explore.js`, edit a product description and refresh. Search for gold. The last fictional price is ₹203. Daily volatility is the population standard deviation of four daily percentage changes. Change the final sample price and show the recalculation.
4. Read the help panel alongside the private incident log. Explain that only the user can submit a report to the official service. Guidance and educational references reviewed 12 December 2026 include [Chakshu](https://sancharsaathi.gov.in/sfc), [India Post](https://www.indiapost.gov.in/banking-services/savings) and [SEBI](https://investor.sebi.gov.in/pdf/reference-material/ppt/PPT%2013%20%20on%20Introduction%20to%20ETFs.pdf).

## 9. Three-minute presentation

Start with `npm run demo` while local MongoDB is running. Use a fictional account and a monthly income of ₹19,000.

- **First minute** — Select Scholarship and scan. Point out why an upfront fee changes the result. Compare Class notice. Explain how the rule score is calculated.
- **Second minute** — Enter ₹400, ₹450, ₹500 and two ₹10,000 group dinners. Open Overview and explain the four warnings on the second dinner. Mark it reviewed.
- **Third minute** — Show the six-deposit goal in section 8. Search gold in Explore & compare. Point out that the price series is fictional. To make a visible change, edit the Class notice button text in public/index.html and refresh.

For a classroom trial, give each of five volunteers a fictional example without showing predictions. Ask what they noticed and what they would do next. Record only the task, whether they completed it, and any point of confusion. Revise a confusing step and repeat the task.

### How to explain the AI result

The app calculates its warnings with readable rules. A separate experiment compares the rules with a text classifier trained on 20 examples. In an external SMS spam check, the classifier raised many false alarms. Spam labels and student fraud labels represent different questions. This result supports keeping the model experimental.

Have a reviewer copy `experiments/scanner/review.tsv` outside the project. Replace UNLABELED with 1 for suspicious, 0 for ordinary, or ? where the context is insufficient. Preserve the tab separator. Aim for balanced coverage without forcing labels. Run `python experiments/scanner/evaluate.py --review reviewed.tsv` from the project folder with scikit-learn installed. The evaluator counts uncertain examples separately.
