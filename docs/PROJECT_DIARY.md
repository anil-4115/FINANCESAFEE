# Project diary

## 10 December 2026 · Teacher demo

Added four editable expense presets drawn from the existing viva guide and a review-status selector for the latest 100 records. Presets require an explicit save. Editing an existing record hides the presets. Signing out resets the filter. Moved the two existing threshold values into named constants so a student can change the comparison and its explanation together. Added examples of live HTML, CSS and JavaScript changes to the viva guide.

Verification used Node 24, a fresh loopback MongoDB Community 7.0.26 data directory and synthetic accounts. Final results:

- `npm test` passed 9 of 9, including equality and one-paise-below cases for both thresholds.
- `npm run test:integration` passed 1 of 1 end-to-end REST tests. It checked another account could neither list, edit nor delete the first student's transaction.
- Headless Chromium completed one local browser rehearsal: register, fill and explicitly save four presets, filter and edit the flagged expense, review it on Overview, find it under Reviewed flags, delete it, sign out and sign back in. Three expenses remained. Desktop viewport was 1280 × 900. At 390 × 844 the transaction screen had no horizontal overflow.
- `git diff --check` passed. The public health endpoint returned `{"status":"ok"}`. The public service received only a read-only health request.

The browser rehearsal covered the transaction demonstration. Scanner, planning and tools were exercised through the API suite only. The historical four-rule acceptance criteria could not be recovered from the shared link. Existing stored records require no migration.

## 10 December 2026 · Recovered Task 4 rules

The original test transcript supplied four thresholds and clarified the optional account income. Replaced the earlier single-rule assessment with four accumulating reasons. The signup form accepts monthly income in rupees and stores paise. Income transactions bypass expense warnings. Edits recalculate reasons and use the original server creation time. Existing documents need no backfill. Added type, month and flag filters before the API's 100-result limit. The frontend keeps reviewed and pending views and displays all saved reasons.

Final checks used synthetic accounts in a fresh local MongoDB 7.0.26 database. Unit tests passed 9/9. The REST integration test passed 1/1 including four simultaneous reasons on a saved expense, account isolation, category validation, five-minute equality and one millisecond outside the window, timestamp spoofing, legacy single-reason reads, filters, edit and delete. A Chromium rehearsal passed signup with income, editable presets, review, logout/login, four displayed reasons, month/type filters and mobile width at 390 px. The initial mobile check found overflow in the month control; stacking the filter fields resolved it.

## Offline scam-message classifier pilot

Run `python experiments/scanner/evaluate.py` with Node and scikit-learn (tested with 1.8.0). The program fits TF-IDF word unigrams and bigrams and logistic regression on 20 invented English messages. Twelve separately written examples are reserved for evaluation. The rule baseline treats Review, High and Critical as warnings. The model uses its default decision threshold.

Of six suspicious and six ordinary examples, rules missed five and flagged one ordinary message. The classifier missed two and flagged one ordinary message. Combining warnings from either detector missed two and flagged two ordinary messages. The model missed the upfront scholarship payment request and flagged a seminar announcement. These hand-written fixtures exercise the workflow; real-world performance remains unknown. Existing unit suite: 9 passed.

## 12 December 2026 · Fraud assistant, planning and comparison

The scanner opens after login. Three fictional examples support a classroom rehearsal. Added a student fee warning, a narrowly scoped protective OTP notice exception and links to India's official reporting services. New planning profile estimates live on the signed-in user. They are separate from signup income and recorded transactions. Existing goals without a monthly contribution still display normally. Added a seven-product educational comparison and three fictional market examples.

Node unit tests passed 11/11. The isolated MongoDB integration test passed 1/1 including profile privacy, validation and existing account isolation checks. Chromium passed the three scan results, planned balance, six-deposit savings example, Funds category, gold search, empty search and Overview. Checked scanner, planning and comparison widths at 390 pixels.

We reused pilot cases while improving rules. The 12 examples now measure regressions only. Rules missed 4/6 suspicious examples and flagged 0/6 ordinary ones. Classifier alone missed 2/6 and flagged 1/6. Either warning missed 1/6 and flagged 1/6. The independent evaluation remains open.

## 12 December 2026 · Classroom release candidate

Added a local-only demo launcher, reset unfinished forms on sign-out and prepared a randomized sheet of 60 fictional messages for independent labeling. The model remains offline.

- `npm test` passed 11/11. `npm run test:integration` passed 1/1 against an isolated MongoDB 7.0.26 server.
- Chromium rehearsed registration, three scans, the four reasons on a repeat expense, review, planning, budgeting, goals, product filters, market search, simulation, report logging, quiz and a second account. All six screens fit at 390 px in the rehearsal. The same flow passed on the local demo launcher. Interrupting it left zero demo databases on the isolated server.
- To repeat the optional browser test, install Python Playwright and its Chromium browser, start a fresh `npm run demo`, then run `python test/classroom.py` from another terminal. The verification environment used a portable Chromium binary with environment-specific launch settings.
- External check using Almeida and Hidalgo's [UCI SMS Spam Collection](https://archive.ics.uci.edu/dataset/228/sms+spam+collection). Download the original ZIP and run `python experiments/scanner/evaluate.py --uci sms+spam+collection.zip`. The script checks the archive hash, removes duplicate messages by trimmed case-folded text and prints only totals. The original model and thresholds were used. Among 642 unique spam and 4,517 ordinary messages, the rules missed 608 spam and flagged zero ordinary messages. The classifier missed 239 spam and flagged 1,418 ordinary messages. Combining the two gave the same counts as the classifier. The corpus measures spam and predates the intended student use case.
- Human labeling, classroom feedback and production release remain pending.
